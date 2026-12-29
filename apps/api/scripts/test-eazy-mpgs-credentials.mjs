/**
 * Verify Eazy MPGS REST API credentials (Integration password, not operator portal login).
 * Usage: npm run test:eazy-credentials
 */
import "dotenv/config";
import { getEazyGatewayConfig, isEazyGatewayEnabled } from "../src/payments/config/eazyGatewayConfig.js";

if (!isEazyGatewayEnabled()) {
  console.error("❌ Eazy is not fully configured.");
  console.error("   Required: EAZY_GATEWAY_ENABLED=true, MERCHANT_ID, API_PASSWORD, BASE_URL");
  process.exit(1);
}

const config = getEazyGatewayConfig();
const authUser = `merchant.${config.merchantId}`;
const token = Buffer.from(`${authUser}:${config.apiPassword}`).toString("base64");
const trackId = `cred-test-${Date.now()}`;

const body = {
  apiOperation: "INITIATE_CHECKOUT",
  order: {
    amount: "1.000",
    currency: "BHD",
    id: trackId,
    description: "Credential test"
  },
  interaction: {
    operation: "PURCHASE",
    returnUrl: `${config.returnUrl}${config.returnUrl.includes("?") ? "&" : "?"}trackId=${trackId}`,
    merchant: {
      name: config.merchantName,
      url: config.merchantUrl
    }
  }
};

console.log(`Testing MPGS auth as ${authUser}`);
console.log(`POST ${config.sessionUrl}`);

const response = await fetch(config.sessionUrl, {
  method: "POST",
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
    Authorization: `Basic ${token}`
  },
  body: JSON.stringify(body)
});

const text = await response.text();
let parsed;
try {
  parsed = JSON.parse(text);
} catch {
  console.error("❌ Non-JSON response:", text.slice(0, 500));
  process.exit(1);
}

if (parsed?.result === "SUCCESS" && parsed?.successIndicator) {
  console.log("✅ Credentials OK — INITIATE_CHECKOUT succeeded.");
  console.log(`   session.id: ${parsed.session?.id ?? "(none)"}`);
  process.exit(0);
}

const explanation = parsed?.error?.explanation ?? parsed?.error?.cause ?? parsed?.result ?? "Unknown error";
console.error(`❌ MPGS rejected the request: ${explanation}`);
if (/invalid credentials/i.test(String(explanation))) {
  console.error("");
  console.error("The operator portal password (PADEL login) is NOT the API password.");
  console.error("Get the correct password from:");
  console.error("  https://eazypay.gateway.mastercard.com/ma");
  console.error("  → Admin → Integration Settings → Password 1 / API password");
  console.error("Then set EAZY_GATEWAY_API_PASSWORD in apps/api/.env and restart the API.");
}
process.exit(1);
