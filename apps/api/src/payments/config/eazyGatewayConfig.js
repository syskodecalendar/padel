const GATEWAY_KEYS = [
  "EAZY_GATEWAY_MERCHANT_ID",
  "EAZY_GATEWAY_API_PASSWORD",
  "EAZY_GATEWAY_BASE_URL"
];

function readEnv(key) {
  return process.env[key]?.trim() ?? "";
}

export function isEazyMpgsConfigured() {
  return GATEWAY_KEYS.every((key) => Boolean(readEnv(key)));
}

export function isEazyGatewayEnabled() {
  if (process.env.EAZY_GATEWAY_ENABLED !== "true") {
    return false;
  }
  return isEazyMpgsConfigured();
}

export function isEazyApplePayEnabled() {
  if (process.env.EAZY_APPLE_PAY_ENABLED !== "true") {
    return false;
  }
  return isEazyMpgsConfigured();
}

export function isEazyApplePayMisconfigured() {
  if (process.env.EAZY_APPLE_PAY_ENABLED !== "true") {
    return false;
  }
  if (!readEnv("EAZY_GATEWAY_API_PASSWORD")) {
    return false;
  }
  return !isEazyMpgsConfigured();
}

export function isEazyGatewayMisconfigured() {
  if (process.env.EAZY_GATEWAY_ENABLED !== "true") {
    return false;
  }
  // Missing API password alone does not block other providers — init fails when Eazy is chosen.
  if (!readEnv("EAZY_GATEWAY_API_PASSWORD")) {
    return false;
  }
  return !isEazyMpgsConfigured();
}

export function getEazyGatewayConfig() {
  const baseUrl = readEnv("EAZY_GATEWAY_BASE_URL").replace(/\/$/, "");
  const apiPublicBase = (process.env.API_PUBLIC_BASE_URL ?? "").replace(/\/$/, "");
  const merchantId = readEnv("EAZY_GATEWAY_MERCHANT_ID");
  const apiVersion = readEnv("EAZY_GATEWAY_API_VERSION") || "81";
  const returnUrl = process.env.EAZY_GATEWAY_RETURN_URL
    ?? (apiPublicBase ? `${apiPublicBase}/api/payments/eazy-gateway/return` : "");

  const frontendBase = (process.env.FRONTEND_URL ?? "http://localhost:5173").split(",")[0].trim();

  return {
    merchantId,
    apiPassword: readEnv("EAZY_GATEWAY_API_PASSWORD"),
    baseUrl,
    apiVersion,
    returnUrl,
    merchantName: process.env.EAZY_GATEWAY_MERCHANT_NAME?.trim() || "Padel Tour Club",
    merchantUrl: process.env.EAZY_GATEWAY_MERCHANT_URL?.trim() || frontendBase,
    sessionUrl: `${baseUrl}/api/rest/version/${apiVersion}/merchant/${merchantId}/session`,
    orderUrl: (orderId) => `${baseUrl}/api/rest/version/${apiVersion}/merchant/${merchantId}/order/${orderId}`
  };
}

const PRIVATE_HOST_PATTERN = /localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\./i;

export function getEazyGatewayCallbackIssues(config) {
  const issues = [];
  if (!config.returnUrl) {
    issues.push("EAZY_GATEWAY_RETURN_URL is required (or set API_PUBLIC_BASE_URL)");
    return issues;
  }
  if (!/^https:\/\//i.test(config.returnUrl)) {
    issues.push("EAZY_GATEWAY_RETURN_URL must use HTTPS");
  }
  if (PRIVATE_HOST_PATTERN.test(config.returnUrl)) {
    issues.push("EAZY_GATEWAY_RETURN_URL must be a public URL (not localhost/LAN)");
  }
  return issues;
}
