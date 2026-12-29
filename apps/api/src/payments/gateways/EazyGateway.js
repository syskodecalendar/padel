import { IPaymentGateway } from "../interfaces/IPaymentGateway.js";
import {
  getEazyGatewayConfig,
  getEazyGatewayCallbackIssues,
  isEazyGatewayEnabled,
  isEazyMpgsConfigured
} from "../config/eazyGatewayConfig.js";
import { redactSecrets } from "../utils/redactSecrets.js";

/** Classify MPGS / Eazy hosted-checkout terminal results. */
export function classifyEazyGatewayResult(providerStatus, errorText = "") {
  const status = String(providerStatus ?? "").toUpperCase();
  const text = String(errorText ?? "").toUpperCase();
  if (status === "CAPTURED" || status === "PAID" || status === "SUCCESS") return "success";
  if (
    status.includes("CANCEL")
    || text.includes("CANCEL")
    || status === "CANCELED"
    || status === "CANCELLED"
  ) {
    return "user_cancelled";
  }
  if (status === "DECLINED" || status === "FAILED" || status === "ERROR") {
    return "declined";
  }
  return "declined";
}

export function mapEazyCallbackOutcome(classification, success) {
  if (success) return "success";
  if (classification === "user_cancelled") return "cancelled";
  return "failed";
}

export function shouldSkipEazyAmountCheckOnFailure(classification) {
  return classification === "user_cancelled" || classification === "declined";
}

function formatEazyAmount(amountMinor, currencyCode) {
  const minor = typeof amountMinor === "bigint" ? amountMinor : BigInt(amountMinor ?? 0);
  if (currencyCode === "BHD") {
    return (Number(minor) / 100).toFixed(3);
  }
  return (Number(minor) / 100).toFixed(2);
}

function buildBasicAuthHeader(merchantId, apiPassword) {
  const token = Buffer.from(`merchant.${merchantId}:${apiPassword}`).toString("base64");
  return `Basic ${token}`;
}

function buildCheckoutUrl(config, session) {
  const sessionId = session?.id ?? "";
  const version = session?.version ?? "";
  if (!sessionId) return null;
  const params = new URLSearchParams();
  if (version) params.set("checkoutVersion", version);
  const query = params.toString();
  return `${config.baseUrl}/checkout/pay/${encodeURIComponent(sessionId)}${query ? `?${query}` : ""}`;
}

function parseOrderResponse(data) {
  const order = data?.order ?? {};
  const status = String(order.status ?? data?.result ?? "").toUpperCase();
  return {
    status,
    amount: order.amount ?? null,
    currency: order.currency ?? null,
    id: order.id ?? null,
    raw: data
  };
}

function toProcessedResult({
  trackId,
  success,
  providerStatus,
  gatewayMetadata = {},
  raw,
  latencyMs
}) {
  return {
    success: Boolean(success),
    retryable: false,
    internalStatus: success ? "SUCCESS" : (providerStatus === "FAILED" || providerStatus === "ERROR" ? "FAILED" : providerStatus),
    providerStatus,
    trackId: trackId ?? "",
    referenceNumber: null,
    gatewayMetadata,
    raw: redactSecrets(raw),
    latencyMs
  };
}

async function eazyApiFetch(url, config, { method = "GET", body } = {}) {
  const startedAt = Date.now();
  const headers = {
    Accept: "application/json",
    Authorization: buildBasicAuthHeader(config.merchantId, config.apiPassword)
  };
  if (body) {
    headers["Content-Type"] = "application/json";
  }
  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const latencyMs = Date.now() - startedAt;
  const text = await response.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    const error = new Error(`Eazy MPGS API returned non-JSON (HTTP ${response.status})`);
    error.statusCode = 502;
    error.code = "EAZY_GATEWAY_API_ERROR";
    throw error;
  }
  if (!response.ok || String(parsed?.result ?? "").toUpperCase() === "ERROR") {
    const message = parsed?.error?.explanation
      ?? parsed?.error?.cause
      ?? parsed?.result
      ?? `Eazy MPGS API error (HTTP ${response.status})`;
    const error = new Error(message);
    error.statusCode = 502;
    error.code = "EAZY_GATEWAY_API_ERROR";
    error.gatewayError = parsed?.error ?? null;
    throw error;
  }
  return { data: parsed, latencyMs };
}

export async function initMpgsHostedCheckout(input) {
  const config = getEazyGatewayConfig();
  const callbackIssues = getEazyGatewayCallbackIssues(config);
  if (callbackIssues.length) {
    const error = new Error(callbackIssues.join(" "));
    error.statusCode = 503;
    error.code = "EAZY_GATEWAY_CALLBACK_URL_INVALID";
    throw error;
  }

  const currencyCode = input.currencyCode ?? "BHD";
  const amountStr = formatEazyAmount(input.amountMinor, currencyCode);
  const trackId = input.trackId;
  const returnUrl = new URL(config.returnUrl);
  returnUrl.searchParams.set("trackId", trackId);

  const requestBody = {
    apiOperation: "INITIATE_CHECKOUT",
    order: {
      amount: amountStr,
      currency: currencyCode,
      id: trackId,
      description: `Booking ${input.bookingId ?? input.paymentId ?? trackId}`
    },
    interaction: {
      operation: "PURCHASE",
      returnUrl: returnUrl.toString(),
      merchant: {
        name: config.merchantName,
        url: config.merchantUrl
      },
      displayControl: {
        shipping: "HIDE",
        billingAddress: "HIDE"
      }
    }
  };
  if (input.customerEmail) {
    requestBody.customer = { email: input.customerEmail };
  }

  const { data, latencyMs } = await eazyApiFetch(config.sessionUrl, config, {
    method: "POST",
    body: requestBody
  });

  const session = data?.session ?? {};
  const successIndicator = data?.successIndicator ?? null;
  const redirectUrl = buildCheckoutUrl(config, session);
  if (!redirectUrl || !successIndicator) {
    const error = new Error("Eazy MPGS did not return checkout session");
    error.statusCode = 502;
    error.code = "EAZY_GATEWAY_INIT_FAILED";
    throw error;
  }

  return {
    mode: "redirect",
    redirectUrl,
    formFields: null,
    sessionParams: {
      successIndicator,
      sessionId: session.id ?? null,
      sessionVersion: session.version ?? null
    },
    requestPayload: redactSecrets({
      ...requestBody,
      apiPassword: "[REDACTED]",
      mpgsResponse: data
    }),
    latencyMs
  };
}

export class EazyGateway extends IPaymentGateway {
  get provider() {
    return "EAZY_GATEWAY";
  }

  async createPayment(_input) {
    return { provider: this.provider };
  }

  async init(input) {
    if (!isEazyGatewayEnabled()) {
      throw new Error("Eazy gateway is not configured");
    }
    return initMpgsHostedCheckout(input);
  }

  async processCallback(body) {
    const trackId = String(body?.trackId ?? body?.trackid ?? "").trim();
    const resultIndicator = String(body?.resultIndicator ?? "").trim();
    const storedIndicator = String(body?._successIndicator ?? "").trim();
    const sessionId = body?.["session.id"] ?? body?.sessionId ?? null;

    if (!trackId) {
      return this._errorResult(body, "Missing trackId");
    }

    const success = Boolean(
      storedIndicator && resultIndicator && resultIndicator === storedIndicator
    );

    return toProcessedResult({
      trackId,
      success,
      providerStatus: success ? "CAPTURED" : (resultIndicator ? "FAILED" : "PENDING"),
      gatewayMetadata: {
        resultIndicator: resultIndicator || null,
        sessionId,
        successIndicator: storedIndicator || null
      },
      raw: body,
      latencyMs: null
    });
  }

  async processError(body) {
    return this.processCallback(body);
  }

  async verify({ trackId }) {
    const inquiry = await this.inquiry({ trackId });
    return inquiry ?? this._errorResult({ trackId }, "Inquiry unavailable");
  }

  async inquiry({ trackId }) {
    if (!isEazyMpgsConfigured() || !trackId) return null;
    const config = getEazyGatewayConfig();
    try {
      const { data, latencyMs } = await eazyApiFetch(config.orderUrl(trackId), config);
      const order = parseOrderResponse(data);
      const success = order.status === "CAPTURED" || order.status === "PAID" || order.status === "SUCCESS";
      return toProcessedResult({
        trackId,
        success,
        providerStatus: order.status || "UNKNOWN",
        gatewayMetadata: {
          amount: order.amount,
          currency: order.currency,
          orderId: order.id
        },
        raw: order.raw,
        latencyMs
      });
    } catch {
      return null;
    }
  }

  _errorResult(body, message) {
    return {
      success: false,
      retryable: false,
      internalStatus: "FAILED",
      providerStatus: "ERROR",
      trackId: String(body?.trackId ?? body?.trackid ?? "").trim(),
      referenceNumber: null,
      gatewayMetadata: { error: "PROCESSING_ERROR", errorText: message },
      raw: redactSecrets(body)
    };
  }
}

export const eazyGateway = new EazyGateway();
