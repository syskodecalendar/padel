const GATEWAY_KEYS = [
  "BENEFIT_GATEWAY_TERMINAL_ID",
  "BENEFIT_GATEWAY_PASSWORD",
  "BENEFIT_GATEWAY_KEY",
  "BENEFIT_GATEWAY_BASE_URL"
];

const LEGACY_MAP = {
  BENEFIT_GATEWAY_TERMINAL_ID: "BENEFIT_TERMINAL_ID",
  BENEFIT_GATEWAY_PASSWORD: "BENEFIT_PASSWORD",
  BENEFIT_GATEWAY_KEY: "BENEFIT_KEY",
  BENEFIT_GATEWAY_BASE_URL: "BENEFIT_BASE_URL"
};

function readEnv(primary, legacy) {
  const value = process.env[primary]?.trim() || process.env[legacy]?.trim();
  if (!process.env[primary]?.trim() && process.env[legacy]?.trim()) {
    console.warn(`[payments] Deprecated env ${legacy}; use ${primary}`);
  }
  return value ?? "";
}

export function isBenefitGatewayEnabled() {
  if (process.env.BENEFIT_GATEWAY_ENABLED !== "true") {
    if (process.env.BENEFIT_ENABLED === "true") {
      return GATEWAY_KEYS.every((key) => Boolean(readEnv(key, LEGACY_MAP[key])));
    }
    return false;
  }
  return GATEWAY_KEYS.every((key) => Boolean(readEnv(key, LEGACY_MAP[key])));
}

export function isBenefitGatewayMisconfigured() {
  const enabled = process.env.BENEFIT_GATEWAY_ENABLED === "true"
    || process.env.BENEFIT_ENABLED === "true";
  if (!enabled) return false;
  return !isBenefitGatewayEnabled();
}

export function getBenefitGatewayConfig() {
  const baseUrl = readEnv("BENEFIT_GATEWAY_BASE_URL", "BENEFIT_BASE_URL").replace(/\/$/, "");
  const apiPublicBase = (process.env.API_PUBLIC_BASE_URL ?? "").replace(/\/$/, "");
  const responseUrl = process.env.BENEFIT_GATEWAY_RESPONSE_URL
    ?? process.env.BENEFIT_RESPONSE_URL
    ?? (apiPublicBase ? `${apiPublicBase}/api/payments/benefit-gateway/response` : "");
  const errorUrl = process.env.BENEFIT_GATEWAY_ERROR_URL
    ?? process.env.BENEFIT_ERROR_URL
    ?? (apiPublicBase ? `${apiPublicBase}/api/payments/benefit-gateway/error` : "");
  const inquiryPath = process.env.BENEFIT_GATEWAY_INQUIRY_URL
    ?? process.env.BENEFIT_INQUIRY_URL
    ?? "/payment/API/inquiry.htm";

  return {
    terminalId: readEnv("BENEFIT_GATEWAY_TERMINAL_ID", "BENEFIT_TERMINAL_ID"),
    password: readEnv("BENEFIT_GATEWAY_PASSWORD", "BENEFIT_PASSWORD"),
    key: readEnv("BENEFIT_GATEWAY_KEY", "BENEFIT_KEY"),
    baseUrl,
    responseUrl,
    errorUrl,
    inquiryUrl: `${baseUrl}${inquiryPath.startsWith("/") ? inquiryPath : `/${inquiryPath}`}`,
    hostedUrl: `${baseUrl}/payment/API/hosted.htm`,
    hostedRequestId: process.env.BENEFIT_GATEWAY_HOSTED_REQUEST_ID?.trim()
      || readEnv("BENEFIT_GATEWAY_TERMINAL_ID", "BENEFIT_TERMINAL_ID"),
    language: process.env.BENEFIT_GATEWAY_LANGUAGE ?? process.env.BENEFIT_LANGUAGE ?? "EN"
  };
}

const PRIVATE_HOST_PATTERN = /localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\./i;

export function getBenefitGatewayCallbackIssues(config) {
  const issues = [];
  for (const [label, url] of [
    ["BENEFIT_GATEWAY_RESPONSE_URL", config.responseUrl],
    ["BENEFIT_GATEWAY_ERROR_URL", config.errorUrl]
  ]) {
    if (!url) {
      issues.push(`${label} is required (must be HTTPS URLs registered with BENEFIT)`);
      continue;
    }
    if (!/^https:\/\//i.test(url)) {
      issues.push(`${label} must use HTTPS — BENEFIT rejects http/LAN callback URLs in trandata`);
    }
    if (PRIVATE_HOST_PATTERN.test(url)) {
      issues.push(`${label} must be a public URL registered with BENEFIT (not localhost/LAN)`);
    }
    if (url.length > 254) {
      issues.push(`${label} exceeds BENEFIT max URL length (254 characters)`);
    }
  }
  return issues;
}

export const CURRENCY_NUMERIC = {
  BHD: "048",
  USD: "840",
  SAR: "682"
};
