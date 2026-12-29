const PAY_KEYS = [
  "BENEFIT_PAY_MERCHANT_ID",
  "BENEFIT_PAY_APP_ID",
  "BENEFIT_PAY_CLIENT_ID",
  "BENEFIT_PAY_SECRET_TOKEN",
  "BENEFIT_PAY_BASE_URL"
];

/** Bundled fallback: apps/padel-pro-management-os/public/benefitpay/InApp.min.js */
const BUNDLED_INAPP_JS_PATH = "/benefitpay/InApp.min.js";

const OFFICIAL_INAPP_JS = {
  sandbox: "https://sandbox.benefitpay.bh/web/v1/inapp/InApp.min.js",
  production: "https://benefitpay.bh/web/v1/inapp/InApp.min.js"
};

const DEFAULT_CHECKOUT_URL = {
  sandbox: "https://benefit-checkout.test-benefitpay.bh",
  production: "https://benefit-checkout.benefitpay.bh"
};

function memberSiteOrigin() {
  return (process.env.FRONTEND_URL ?? "").split(",")[0].trim().replace(/\/$/, "");
}

export function isSandboxBenefitPayBaseUrl(baseUrl) {
  const lower = (baseUrl ?? "").toLowerCase();
  return lower.includes("sandbox.benefitpay")
    || lower.includes("test-benefitpay");
}

function isProductionBenefitPayBaseUrl(baseUrl) {
  const lower = (baseUrl ?? "").toLowerCase();
  return lower.includes("benefitpay.bh") && !isSandboxBenefitPayBaseUrl(baseUrl);
}

/**
 * InApp SDK script URL returned to the browser.
 * Prefer Benefit-hosted SDK (matches checkout environment); bundled copy is last resort.
 */
export function resolveInAppJsUrl() {
  const explicit = process.env.BENEFIT_PAY_INAPP_JS_URL?.trim();
  if (explicit) return explicit;
  const baseUrl = (process.env.BENEFIT_PAY_BASE_URL ?? "").replace(/\/$/, "");
  if (isSandboxBenefitPayBaseUrl(baseUrl)) return OFFICIAL_INAPP_JS.sandbox;
  if (isProductionBenefitPayBaseUrl(baseUrl)) return OFFICIAL_INAPP_JS.production;
  const origin = memberSiteOrigin();
  if (origin) return `${origin}${BUNDLED_INAPP_JS_PATH}`;
  return BUNDLED_INAPP_JS_PATH;
}

/** Checkout iframe host used by InApp.open (separate from check-status API base URL). */
export function resolveCheckoutUrl() {
  const explicit = process.env.BENEFIT_PAY_CHECKOUT_URL?.trim();
  if (explicit) return explicit;
  const baseUrl = (process.env.BENEFIT_PAY_BASE_URL ?? "").replace(/\/$/, "");
  if (isSandboxBenefitPayBaseUrl(baseUrl)) return DEFAULT_CHECKOUT_URL.sandbox;
  if (isProductionBenefitPayBaseUrl(baseUrl)) return DEFAULT_CHECKOUT_URL.production;
  return DEFAULT_CHECKOUT_URL.sandbox;
}

export function isBenefitPayEnabled() {
  return process.env.BENEFIT_PAY_ENABLED === "true"
    && PAY_KEYS.every((key) => Boolean(process.env[key]?.trim()));
}

export function isBenefitPayMisconfigured() {
  if (process.env.BENEFIT_PAY_ENABLED !== "true") return false;
  return !isBenefitPayEnabled();
}

export function getBenefitPayConfig() {
  const baseUrl = (process.env.BENEFIT_PAY_BASE_URL ?? "").replace(/\/$/, "");
  return {
    merchantId: process.env.BENEFIT_PAY_MERCHANT_ID ?? "",
    appId: process.env.BENEFIT_PAY_APP_ID ?? "",
    clientId: process.env.BENEFIT_PAY_CLIENT_ID ?? "",
    secretToken: process.env.BENEFIT_PAY_SECRET_TOKEN ?? "",
    baseUrl,
    checkStatusUrl: `${baseUrl}/web/v1/merchant/transaction/check-status`,
    inAppJsUrl: resolveInAppJsUrl(),
    checkoutUrl: resolveCheckoutUrl(),
    qrTimeout: Number.parseInt(process.env.BENEFIT_PAY_QR_TIMEOUT ?? "300", 10)
  };
}
