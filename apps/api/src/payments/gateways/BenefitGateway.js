import { IPaymentGateway } from "../interfaces/IPaymentGateway.js";
import { encryptTrandata, decryptTrandata } from "../encryption/benefitEncryption.js";
import {
  getBenefitGatewayConfig,
  getBenefitGatewayCallbackIssues,
  CURRENCY_NUMERIC,
  isBenefitGatewayEnabled
} from "../config/benefitGatewayConfig.js";
import { redactSecrets } from "../utils/redactSecrets.js";

/** Classify BENEFIT hosted-gateway terminal results for certification + finalization. */
export function classifyBenefitGatewayResult(providerStatus, errorText = "") {
  const status = String(providerStatus ?? "").toUpperCase();
  const text = String(errorText ?? "").toUpperCase();
  if (status === "CAPTURED" || status === "SUCCESS") return "success";
  if (text.includes("DENIED BY RISK") || status.includes("DENIED BY RISK")) return "risk_denied";
  if (
    status.includes("CANCEL")
    || text.includes("CANCEL")
    || status === "CANCELED"
    || status === "CANCELLED"
  ) {
    return "user_cancelled";
  }
  if (status === "NOT CAPTURED" || status === "DECLINED" || status === "FAILED" || status === "ERROR") {
    return "declined";
  }
  return "declined";
}

export function mapGatewayCallbackOutcome(classification, success) {
  if (success) return "success";
  if (classification === "user_cancelled" || classification === "risk_denied") return "cancelled";
  return "failed";
}

export function shouldSkipAmountCheckOnFailure(classification) {
  return classification === "user_cancelled"
    || classification === "risk_denied"
    || classification === "declined";
}

function extractTrackIdFromBody(body) {
  if (!body || typeof body !== "object") return "";
  const lower = {};
  for (const [k, v] of Object.entries(body)) {
    lower[k.toLowerCase()] = v;
  }
  return String(lower.trackid ?? lower.track_id ?? "").trim();
}

/**
 * Resolve trackId from a BENEFIT callback body (top-level fields or encrypted trandata).
 * @param {Record<string, unknown>} body
 * @returns {string}
 */
export function extractBenefitCallbackTrackId(body) {
  const fromBody = extractTrackIdFromBody(body);
  if (fromBody) return fromBody;
  const trandata = body?.trandata ?? body?.["trandata"];
  if (!trandata) return "";
  try {
    const config = getBenefitGatewayConfig();
    const decrypted = decryptTrandata(trandata, config.key);
    const fields = parseGatewayFields(decrypted);
    return String(fields.trackid ?? "").trim();
  } catch {
    return "";
  }
}

function formatBenefitAmount(amountMinor, currencyCode) {
  const minor = typeof amountMinor === "bigint" ? amountMinor : BigInt(amountMinor ?? 0);
  if (currencyCode === "BHD") {
    return (Number(minor) / 100).toFixed(3);
  }
  return (Number(minor) / 100).toFixed(2);
}

/** Benefit JSON may return paymentid/tranid as numbers; Prisma string columns reject Int. */
function asOptionalString(value) {
  if (value == null || value === "") return null;
  return String(value);
}

function parseGatewayFields(data) {
  const lower = {};
  for (const [k, v] of Object.entries(data ?? {})) {
    lower[k.toLowerCase()] = v;
  }
  return {
    paymentid: asOptionalString(lower.paymentid ?? lower.payment_id ?? null),
    result: String(lower.result ?? lower.status ?? "").toUpperCase(),
    tranid: asOptionalString(lower.tranid ?? lower.tran_id ?? null),
    ref: asOptionalString(lower.ref ?? lower.referenceid ?? null),
    trackid: asOptionalString(lower.trackid ?? lower.track_id ?? null) ?? "",
    amt: asOptionalString(lower.amt ?? lower.amount ?? null),
    auth: asOptionalString(lower.auth ?? lower.authorization ?? null),
    postdate: asOptionalString(lower.postdate ?? lower.post_date ?? null),
    udf1: asOptionalString(lower.udf1 ?? null),
    udf2: asOptionalString(lower.udf2 ?? null),
    udf3: asOptionalString(lower.udf3 ?? null),
    udf4: asOptionalString(lower.udf4 ?? null),
    udf5: asOptionalString(lower.udf5 ?? null),
    error: asOptionalString(lower.error ?? null),
    errortext: asOptionalString(lower.errortext ?? lower.error_text ?? null),
    raw: data
  };
}

function toProcessedResult(fields, { trackId, success, latencyMs } = {}) {
  const result = fields.result || "UNKNOWN";
  return {
    success: Boolean(success),
    retryable: false,
    internalStatus: success ? "SUCCESS" : (result === "FAILED" || result === "ERROR" ? "FAILED" : result),
    providerStatus: result,
    trackId: fields.trackid || trackId || "",
    referenceNumber: null,
    gatewayMetadata: {
      gatewayPaymentId: fields.paymentid,
      gatewayTransactionId: fields.tranid,
      referenceId: fields.ref,
      amount: fields.amt,
      auth: fields.auth,
      postDate: fields.postdate,
      udfs: {
        udf1: fields.udf1,
        udf2: fields.udf2,
        udf3: fields.udf3,
        udf4: fields.udf4,
        udf5: fields.udf5
      },
      error: fields.error,
      errorText: fields.errortext
    },
    raw: redactSecrets(fields.raw),
    latencyMs
  };
}

async function requestHostedPaymentPage(config, trandata) {
  const startedAt = Date.now();
  const response = await fetch(config.hostedUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify([{ id: config.hostedRequestId, trandata }])
  });
  const latencyMs = Date.now() - startedAt;
  const text = await response.text();

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`BENEFIT hosted API returned non-JSON response (HTTP ${response.status})`);
  }

  const entry = Array.isArray(parsed) ? parsed[0] : parsed;
  const status = String(entry?.status ?? "");
  const paymentPageUrl = entry?.result ?? entry?.Result ?? null;

  if (!response.ok || status !== "1" || !paymentPageUrl) {
    const message = entry?.errorText
      ?? entry?.errortext
      ?? entry?.error
      ?? "BENEFIT hosted API did not return a payment page URL";
    const error = new Error(message);
    error.statusCode = 502;
    error.code = "BENEFIT_HOSTED_INIT_FAILED";
    error.gatewayError = entry?.error ?? null;
    throw error;
  }

  return {
    paymentPageUrl,
    raw: redactSecrets(parsed),
    latencyMs
  };
}

export class BenefitGateway extends IPaymentGateway {
  get provider() {
    return "BENEFIT_GATEWAY";
  }

  /** @deprecated */
  get name() {
    return "benefit_gateway";
  }

  async createPayment(_input) {
    return { provider: this.provider };
  }

  async init(input) {
    if (!isBenefitGatewayEnabled()) {
      throw new Error("BENEFIT gateway is not configured");
    }
    const config = getBenefitGatewayConfig();
    const callbackIssues = getBenefitGatewayCallbackIssues(config);
    if (callbackIssues.length) {
      const error = new Error(callbackIssues.join(" "));
      error.statusCode = 503;
      error.code = "BENEFIT_GATEWAY_CALLBACK_URL_INVALID";
      throw error;
    }
    const currencyCode = input.currencyCode ?? "BHD";
    const amountStr = formatBenefitAmount(input.amountMinor, currencyCode);

    const transaction = {
      action: "1",
      amt: amountStr,
      currencycode: CURRENCY_NUMERIC[currencyCode] ?? CURRENCY_NUMERIC.BHD,
      id: config.terminalId,
      password: config.password,
      trackId: input.trackId,
      responseURL: config.responseUrl,
      errorURL: config.errorUrl,
      udf1: "",
      udf2: input.bookingId ?? "",
      udf3: input.clubId ?? "",
      udf4: input.correlationId ?? "",
      udf5: input.merchantOrderId ?? ""
    };

    const trandata = encryptTrandata(transaction, config.key);
    const requestPayload = redactSecrets({ ...transaction, trandata });
    const hosted = await requestHostedPaymentPage(config, trandata);

    return {
      mode: "redirect",
      redirectUrl: hosted.paymentPageUrl,
      formFields: null,
      requestPayload: {
        ...requestPayload,
        hostedRequest: { id: config.hostedRequestId },
        hostedResponse: hosted.raw
      },
      latencyMs: hosted.latencyMs
    };
  }

  async processCallback(body) {
    return this.processResponse(body);
  }

  async processResponse(body) {
    const config = getBenefitGatewayConfig();
    const trandata = body?.trandata ?? body?.["trandata"];
    if (!trandata) {
      return this._errorResult(body, "Missing trandata");
    }
    let decrypted;
    try {
      decrypted = decryptTrandata(trandata, config.key);
    } catch {
      return this._errorResult(body, "Failed to decrypt trandata");
    }
    const fields = parseGatewayFields(decrypted);
    const success = fields.result === "CAPTURED" || fields.result === "SUCCESS";
    return toProcessedResult(fields, { success });
  }

  async processError(body) {
    const config = getBenefitGatewayConfig();
    let fields = parseGatewayFields(body);
    if (body?.trandata) {
      try {
        const decrypted = decryptTrandata(body.trandata, config.key);
        fields = parseGatewayFields(decrypted);
      } catch {
        /* keep raw fields */
      }
    }
    return toProcessedResult(fields, { success: false });
  }

  async verify({ trackId }) {
    const inquiry = await this.inquiry({ trackId });
    return inquiry ?? this._errorResult({ trackid: trackId }, "Inquiry unavailable");
  }

  async inquiry({ trackId }) {
    if (!isBenefitGatewayEnabled()) return null;
    const config = getBenefitGatewayConfig();
    const transaction = {
      id: config.terminalId,
      password: config.password,
      action: "8",
      trackId,
      udf5: "INQUIRY"
    };
    const trandata = encryptTrandata(transaction, config.key);
    const startedAt = Date.now();
    const response = await fetch(config.inquiryUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        id: config.terminalId,
        trandata
      }).toString()
    });
    const text = await response.text();
    const latencyMs = Date.now() - startedAt;
    let parsed = { raw: text, result: "UNKNOWN" };
    try {
      const params = new URLSearchParams(text);
      const responseTrandata = params.get("trandata");
      if (responseTrandata) {
        const decrypted = decryptTrandata(responseTrandata, config.key);
        parsed = parseGatewayFields(decrypted);
      }
    } catch {
      /* inquiry response may vary */
    }
    const result = String(parsed.result ?? "").toUpperCase();
    const success = result === "CAPTURED" || result === "SUCCESS";
    return toProcessedResult(parsed, { trackId, success, latencyMs });
  }

  _errorResult(body, message) {
    return {
      success: false,
      retryable: false,
      internalStatus: "FAILED",
      providerStatus: "ERROR",
      trackId: extractTrackIdFromBody(body),
      referenceNumber: null,
      gatewayMetadata: { error: "PROCESSING_ERROR", errorText: message },
      raw: redactSecrets(body)
    };
  }
}

export const benefitGateway = new BenefitGateway();
