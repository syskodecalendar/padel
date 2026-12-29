import crypto from "crypto";
import { IPaymentGateway } from "../interfaces/IPaymentGateway.js";
import { getBenefitPayConfig, isBenefitPayEnabled } from "../config/benefitPayConfig.js";
import { redactSecrets } from "../utils/redactSecrets.js";

const SDK_SESSION_HASH_FIELDS = [
  "appId",
  "merchantId",
  "referenceNumber",
  "transactionAmount",
  "transactionCurrency"
];
const CHECK_STATUS_HASH_FIELDS = ["appId", "merchantId", "referenceNumber", "transactionAmount"];

const PENDING_CODES = new Set(["PENDING", "IN_PROGRESS", "PROCESSING", "01", "02"]);

/** BenefitPay InApp uses ISO "BHD", not gateway numeric code "048". */
export function normalizeBenefitPayTransactionCurrency(currencyCode) {
  const code = String(currencyCode ?? "BHD").trim().toUpperCase();
  if (code === "048" || code === "BHD") return "BHD";
  return code;
}

export function formatBenefitPayAmount(amountMinor, currencyCode) {
  const minor = typeof amountMinor === "bigint" ? amountMinor : BigInt(amountMinor ?? 0);
  const normalized = normalizeBenefitPayTransactionCurrency(currencyCode);
  if (normalized === "BHD") {
    // Booking quotes store BHD in hundredths (same as BENEFIT Gateway hosted flow).
    return (Number(minor) / 100).toFixed(3);
  }
  return (Number(minor) / 100).toFixed(2);
}

export function buildKeyValHash(fields, fieldOrder) {
  const keys = fieldOrder ?? Object.keys(fields).sort();
  return keys.map((key) => `${key}=${fields[key] ?? ""}`).join("&");
}

/** InApp SDK session: comma-separated quoted fields (FOO / Benefit Direct Pay). */
export function buildSdkSessionSignatureString(fields, fieldOrder = SDK_SESSION_HASH_FIELDS) {
  return fieldOrder.map((key) => `${key}="${fields[key] ?? ""}"`).join(",");
}

export function computeSecureHash(hashedString, secretToken) {
  return crypto.createHmac("sha256", secretToken).update(hashedString, "utf8").digest("hex");
}

/** InApp SDK session: HMAC-SHA256 → base64 (not hex). */
export function computeSdkSessionSecureHash(signatureString, secretToken) {
  return crypto.createHmac("sha256", secretToken).update(signatureString, "utf8").digest("base64");
}

export class BenefitPayGateway extends IPaymentGateway {
  get provider() {
    return "BENEFIT_PAY";
  }

  /** @deprecated */
  get name() {
    return "benefit_pay";
  }

  async createPayment(_input) {
    return { provider: this.provider };
  }

  async init(ctx) {
    if (!isBenefitPayEnabled()) {
      throw new Error("BenefitPay is not configured");
    }
    const config = getBenefitPayConfig();
    const referenceNumber = ctx.referenceNumber ?? ctx.paymentId;
    const transactionAmount = formatBenefitPayAmount(ctx.amountMinor, ctx.currencyCode);
    const transactionCurrency = normalizeBenefitPayTransactionCurrency(ctx.currencyCode);

    const hashFields = {
      appId: config.appId,
      merchantId: config.merchantId,
      referenceNumber,
      transactionAmount,
      transactionCurrency
    };
    const hashedString = buildSdkSessionSignatureString(hashFields);
    const secure_hash = computeSdkSessionSecureHash(hashedString, config.secretToken);

    const sessionParams = {
      merchantId: config.merchantId,
      appId: config.appId,
      referenceNumber,
      transactionAmount,
      transactionCurrency,
      hashedString,
      secure_hash,
      secureHash: secure_hash,
      qr_timeout: config.qrTimeout,
      merchantTimeout: config.qrTimeout,
      showResult: 1,
      hideMobileQR: 0,
      paymentType: "web"
    };

    return {
      mode: "popup",
      sessionParams,
      requestPayload: redactSecrets({
        ...sessionParams,
        inAppJsUrl: config.inAppJsUrl,
        checkoutUrl: config.checkoutUrl
      })
    };
  }

  async verify(ctx) {
    if (!isBenefitPayEnabled()) {
      throw new Error("BenefitPay is not configured");
    }
    const config = getBenefitPayConfig();
    const referenceNumber = ctx.referenceNumber ?? ctx.paymentId;
    const transactionAmount = formatBenefitPayAmount(ctx.amountMinor, ctx.currencyCode);

    const body = {
      merchantId: config.merchantId,
      appId: config.appId,
      referenceNumber,
      transactionAmount
    };
    const hashedString = buildKeyValHash(body, CHECK_STATUS_HASH_FIELDS);
    const signature = computeSecureHash(hashedString, config.secretToken);

    const startedAt = Date.now();
    const response = await fetch(config.checkStatusUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CLIENT-ID": config.clientId,
        "X-FOO-Signature": signature
      },
      body: JSON.stringify(body)
    });
    const latencyMs = Date.now() - startedAt;
    let data;
    try {
      data = await response.json();
    } catch {
      data = { status: "FAILED", raw: await response.text() };
    }

    const providerStatus = String(data?.status ?? data?.response?.status ?? "").toLowerCase();
    const success = providerStatus === "success";
    const retryable = !success && (
      PENDING_CODES.has(providerStatus.toUpperCase())
      || PENDING_CODES.has(String(data?.code ?? ""))
    );

    return {
      success,
      retryable,
      internalStatus: success ? "SUCCESS" : (retryable ? "PENDING" : "FAILED"),
      providerStatus,
      referenceNumber,
      gatewayMetadata: {
        authorization_code: data?.authorization_code ?? data?.response?.authorization_code ?? null,
        rrn: data?.rrn ?? data?.response?.rrn ?? null,
        receipt_no: data?.receipt_no ?? data?.response?.receipt_no ?? null,
        wallet_key: data?.wallet_key ?? data?.response?.wallet_key ?? null,
        raw: redactSecrets(data)
      },
      raw: redactSecrets(data),
      latencyMs
    };
  }

  async processCallback() {
    throw new Error("BenefitPay does not use server callbacks");
  }

  async processError() {
    throw new Error("BenefitPay does not use server error callbacks");
  }

  async inquiry(ctx) {
    return this.verify(ctx);
  }
}

export const benefitPayGateway = new BenefitPayGateway();
