import test from "node:test";
import assert from "node:assert/strict";
import {
  buildKeyValHash,
  buildSdkSessionSignatureString,
  computeSecureHash,
  computeSdkSessionSecureHash,
  formatBenefitPayAmount,
  normalizeBenefitPayTransactionCurrency,
  BenefitPayGateway
} from "../src/payments/gateways/BenefitPayGateway.js";

test("buildKeyValHash uses explicit field order", () => {
  const hash = buildKeyValHash({
    merchantId: "M1",
    appId: "A1",
    referenceNumber: "ref-1",
    transactionAmount: "10.000"
  }, ["appId", "merchantId", "referenceNumber", "transactionAmount"]);
  assert.equal(hash, "appId=A1&merchantId=M1&referenceNumber=ref-1&transactionAmount=10.000");
});

test("computeSecureHash is deterministic HMAC-SHA256 hex", () => {
  const hashedString = "appId=A1&merchantId=M1&referenceNumber=ref-1&transactionAmount=10.000";
  const sig = computeSecureHash(hashedString, "test-secret");
  assert.equal(sig, computeSecureHash(hashedString, "test-secret"));
  assert.match(sig, /^[a-f0-9]{64}$/);
});

test("buildSdkSessionSignatureString uses quoted comma format with currency", () => {
  const signatureString = buildSdkSessionSignatureString({
    appId: "7006424777",
    merchantId: "00003412",
    referenceNumber: "8a488a87-7549-49b8-86fd-74b4a9d4f50b",
    transactionAmount: "16.000",
    transactionCurrency: "BHD"
  });
  assert.equal(
    signatureString,
    'appId="7006424777",merchantId="00003412",referenceNumber="8a488a87-7549-49b8-86fd-74b4a9d4f50b",transactionAmount="16.000",transactionCurrency="BHD"'
  );
});

test("computeSdkSessionSecureHash matches local test fixture", () => {
  const signatureString =
    'appId="7006424777",merchantId="00003412",referenceNumber="8a488a87-7549-49b8-86fd-74b4a9d4f50b",transactionAmount="16.000",transactionCurrency="BHD"';
  const hash = computeSdkSessionSecureHash(
    signatureString,
    "local-benefitpay-test-secret"
  );
  assert.equal(hash, "kJ6NuX0l932eLkRfRwf2sPXApEDGxdleInCW6zK6szI=");
});

test("formatBenefitPayAmount uses 3 decimals for BHD (minor = hundredths)", () => {
  assert.equal(formatBenefitPayAmount(1300n, "BHD"), "13.000");
  assert.equal(formatBenefitPayAmount(1300n, "048"), "13.000");
});

test("normalizeBenefitPayTransactionCurrency maps 048 to BHD", () => {
  assert.equal(normalizeBenefitPayTransactionCurrency("048"), "BHD");
  assert.equal(normalizeBenefitPayTransactionCurrency("bhd"), "BHD");
});

test("BenefitPayGateway.init returns popup session params", async () => {
  const prev = { ...process.env };
  process.env.BENEFIT_PAY_ENABLED = "true";
  process.env.BENEFIT_PAY_MERCHANT_ID = "M1";
  process.env.BENEFIT_PAY_APP_ID = "A1";
  process.env.BENEFIT_PAY_CLIENT_ID = "C1";
  process.env.BENEFIT_PAY_SECRET_TOKEN = "secret-token";
  process.env.BENEFIT_PAY_BASE_URL = "https://benefitpay.test";
  process.env.FRONTEND_URL = "https://members.test";

  const gateway = new BenefitPayGateway();
  try {
    const result = await gateway.init({
      paymentId: "pay-123",
      referenceNumber: "pay-123",
      amountMinor: 1050n,
      currencyCode: "BHD",
      bookingId: "bk-1"
    });
    assert.equal(result.mode, "popup");
    assert.equal(result.sessionParams.merchantId, "M1");
    assert.equal(result.sessionParams.referenceNumber, "pay-123");
    assert.equal(result.sessionParams.transactionAmount, "10.500");
    assert.equal(result.sessionParams.transactionCurrency, "BHD");
    assert.ok(result.sessionParams.secure_hash);
    assert.match(result.sessionParams.secure_hash, /^[A-Za-z0-9+/]+=*$/);
    assert.equal(result.sessionParams.showResult, 1);
    assert.equal(result.sessionParams.hideMobileQR, 0);
    assert.equal(result.sessionParams.secureHash, result.sessionParams.secure_hash);
    assert.ok(result.sessionParams.hashedString.includes('transactionCurrency="BHD"'));
    assert.equal(result.requestPayload?.inAppJsUrl, "https://members.test/benefitpay/InApp.min.js");
    assert.equal(result.requestPayload?.checkoutUrl, "https://benefit-checkout.test-benefitpay.bh");
  } finally {
    process.env = prev;
  }
});
