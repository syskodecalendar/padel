import { verifyLocalIsolation } from "./localIsolation.js";
import { verifyStandaloneConfiguration } from "./standaloneConfig.js";

function isProdLike() {
  const env = (process.env.NODE_ENV ?? "").toLowerCase();
  return env === "production" || env === "staging";
}

const GATEWAY_REQUIRED = [
  "BENEFIT_GATEWAY_TERMINAL_ID",
  "BENEFIT_GATEWAY_PASSWORD",
  "BENEFIT_GATEWAY_KEY",
  "BENEFIT_GATEWAY_BASE_URL"
];

const PAY_REQUIRED = [
  "BENEFIT_PAY_MERCHANT_ID",
  "BENEFIT_PAY_APP_ID",
  "BENEFIT_PAY_CLIENT_ID",
  "BENEFIT_PAY_SECRET_TOKEN",
  "BENEFIT_PAY_BASE_URL"
];

function missingKeys(keys) {
  return keys.filter((key) => !process.env[key]?.trim());
}

export function verifyRequiredSecrets() {
  verifyLocalIsolation();
  verifyStandaloneConfiguration();
  const required = ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "DATABASE_URL"];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length && isProdLike()) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  if (isProdLike() && process.env.BENEFIT_GATEWAY_ENABLED === "true") {
    const gatewayMissing = missingKeys(GATEWAY_REQUIRED);
    if (gatewayMissing.length) {
      throw new Error(`Missing BENEFIT gateway variables: ${gatewayMissing.join(", ")}`);
    }
  }

  if (isProdLike() && process.env.BENEFIT_PAY_ENABLED === "true") {
    const payMissing = missingKeys(PAY_REQUIRED);
    if (payMissing.length) {
      throw new Error(`Missing BenefitPay variables: ${payMissing.join(", ")}`);
    }
  }
}
