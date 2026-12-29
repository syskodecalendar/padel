import test from "node:test";
import assert from "node:assert/strict";
import {
  BenefitGateway,
  classifyBenefitGatewayResult,
  extractBenefitCallbackTrackId,
  mapGatewayCallbackOutcome
} from "../src/payments/gateways/BenefitGateway.js";
import { encryptTrandata } from "../src/payments/encryption/benefitEncryption.js";

const gateway = new BenefitGateway();

test("BenefitGateway.init POSTs to hosted API and returns payment page URL", async () => {
  const prev = { ...process.env };
  process.env.BENEFIT_GATEWAY_ENABLED = "true";
  process.env.BENEFIT_GATEWAY_TERMINAL_ID = "TERM001";
  process.env.BENEFIT_GATEWAY_PASSWORD = "secret-pass";
  process.env.BENEFIT_GATEWAY_KEY = "12345678901234567890123456789012";
  process.env.BENEFIT_GATEWAY_BASE_URL = "https://benefit.test";
  process.env.BENEFIT_GATEWAY_RESPONSE_URL = "https://api.test/payments/benefit-gateway/response";
  process.env.BENEFIT_GATEWAY_ERROR_URL = "https://api.test/payments/benefit-gateway/error";

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    assert.equal(url, "https://benefit.test/payment/API/hosted.htm");
    assert.equal(opts.method, "POST");
    assert.equal(opts.headers["Content-Type"], "application/json");
    const body = JSON.parse(opts.body);
    assert.ok(Array.isArray(body));
    assert.equal(body[0].id, "TERM001");
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify([{
        result: "https://benefit.test/payment/paymentpage.htm?PaymentID=130202609819763895",
        status: "1"
      }])
    };
  };

  try {
    const result = await gateway.init({
      trackId: "track-001",
      merchantOrderId: "booking-001",
      amount: 10.5,
      amountMinor: 1300n,
      currencyCode: "BHD",
      customerId: "user-1",
      bookingId: "booking-001",
      clubId: "club-1",
      correlationId: "corr-1"
    });
    assert.equal(result.mode, "redirect");
    assert.equal(
      result.redirectUrl,
      "https://benefit.test/payment/paymentpage.htm?PaymentID=130202609819763895"
    );
    assert.equal(result.formFields, null);
    assert.equal(result.requestPayload.password, "[REDACTED]");
    assert.equal(result.requestPayload.trackId, "track-001");
    assert.equal(result.requestPayload.udf2, "booking-001");
  } finally {
    globalThis.fetch = originalFetch;
    process.env = prev;
  }
});

test("BenefitGateway.processResponse decrypts CAPTURED callback", async () => {
  const key = "12345678901234567890123456789012";
  const trandata = encryptTrandata({
    result: "CAPTURED",
    trackId: "track-99",
    paymentid: "pay-1",
    tranid: "tran-1",
    ref: "ref-1",
    amt: "15.000",
    udf2: "booking-99"
  }, key);

  const prev = { ...process.env };
  process.env.BENEFIT_GATEWAY_KEY = key;
  process.env.BENEFIT_GATEWAY_ENABLED = "true";
  process.env.BENEFIT_GATEWAY_TERMINAL_ID = "T";
  process.env.BENEFIT_GATEWAY_PASSWORD = "P";
  process.env.BENEFIT_GATEWAY_BASE_URL = "https://benefit.test";

  try {
    const processed = await gateway.processResponse({ trandata });
    assert.equal(processed.success, true);
    assert.equal(processed.providerStatus, "CAPTURED");
    assert.equal(processed.trackId, "track-99");
    assert.equal(processed.gatewayMetadata.udfs.udf2, "booking-99");
  } finally {
    process.env = prev;
  }
});

test("BenefitGateway.processResponse coerces numeric paymentid to string", async () => {
  const key = "12345678901234567890123456789012";
  const trandata = encryptTrandata({
    result: "CAPTURED",
    trackid: "track-num-1",
    paymentid: 302202621804314500,
    tranid: 1234567890,
    ref: 621850000242,
    amt: 16,
    udf2: "pay-uuid-1"
  }, key);

  const prev = { ...process.env };
  process.env.BENEFIT_GATEWAY_KEY = key;
  process.env.BENEFIT_GATEWAY_ENABLED = "true";
  process.env.BENEFIT_GATEWAY_TERMINAL_ID = "T";
  process.env.BENEFIT_GATEWAY_PASSWORD = "P";
  process.env.BENEFIT_GATEWAY_BASE_URL = "https://benefit.test";

  try {
    const processed = await gateway.processResponse({ trandata });
    assert.equal(processed.success, true);
    assert.equal(typeof processed.gatewayMetadata.gatewayPaymentId, "string");
    assert.equal(processed.gatewayMetadata.gatewayPaymentId, "302202621804314500");
    assert.equal(typeof processed.gatewayMetadata.gatewayTransactionId, "string");
    assert.equal(typeof processed.gatewayMetadata.referenceId, "string");
    assert.equal(typeof processed.gatewayMetadata.amount, "string");
  } finally {
    process.env = prev;
  }
});

test("classifyBenefitGatewayResult maps certification outcomes", () => {
  assert.equal(classifyBenefitGatewayResult("CAPTURED", ""), "success");
  assert.equal(classifyBenefitGatewayResult("NOT CAPTURED", ""), "declined");
  assert.equal(classifyBenefitGatewayResult("CANCELED", ""), "user_cancelled");
  assert.equal(classifyBenefitGatewayResult("FAILED", "DENIED BY RISK"), "risk_denied");
  assert.equal(mapGatewayCallbackOutcome("user_cancelled", false), "cancelled");
  assert.equal(mapGatewayCallbackOutcome("declined", false), "failed");
  assert.equal(mapGatewayCallbackOutcome("success", true), "success");
});

test("BenefitGateway.processError decrypts CANCELED callback", async () => {
  const key = "12345678901234567890123456789012";
  const trandata = encryptTrandata({
    result: "CANCELED",
    trackid: "track-cancel-1",
    errortext: "Transaction canceled by user"
  }, key);

  const prev = { ...process.env };
  process.env.BENEFIT_GATEWAY_KEY = key;
  process.env.BENEFIT_GATEWAY_ENABLED = "true";
  process.env.BENEFIT_GATEWAY_TERMINAL_ID = "T";
  process.env.BENEFIT_GATEWAY_PASSWORD = "P";
  process.env.BENEFIT_GATEWAY_BASE_URL = "https://benefit.test";

  try {
    const processed = await gateway.processError({ trandata });
    assert.equal(processed.success, false);
    assert.equal(processed.providerStatus, "CANCELED");
    assert.equal(processed.trackId, "track-cancel-1");
    assert.equal(classifyBenefitGatewayResult(processed.providerStatus, processed.gatewayMetadata.errorText), "user_cancelled");
  } finally {
    process.env = prev;
  }
});

test("BenefitGateway.processError handles DENIED BY RISK errortext", async () => {
  const key = "12345678901234567890123456789012";
  const trandata = encryptTrandata({
    result: "FAILED",
    trackid: "track-risk-1",
    errortext: "DENIED BY RISK"
  }, key);

  const prev = { ...process.env };
  process.env.BENEFIT_GATEWAY_KEY = key;
  process.env.BENEFIT_GATEWAY_ENABLED = "true";
  process.env.BENEFIT_GATEWAY_TERMINAL_ID = "T";
  process.env.BENEFIT_GATEWAY_PASSWORD = "P";
  process.env.BENEFIT_GATEWAY_BASE_URL = "https://benefit.test";

  try {
    const processed = await gateway.processError({ trandata });
    assert.equal(processed.success, false);
    assert.equal(classifyBenefitGatewayResult(processed.providerStatus, processed.gatewayMetadata.errorText), "risk_denied");
    assert.equal(mapGatewayCallbackOutcome("risk_denied", false), "cancelled");
  } finally {
    process.env = prev;
  }
});

test("extractBenefitCallbackTrackId reads trackid from encrypted trandata", () => {
  const key = "12345678901234567890123456789012";
  const prevKey = process.env.BENEFIT_GATEWAY_KEY;
  process.env.BENEFIT_GATEWAY_KEY = key;
  try {
    const trandata = encryptTrandata({ result: "CAPTURED", trackid: "track-from-td" }, key);
    assert.equal(extractBenefitCallbackTrackId({ trandata }), "track-from-td");
    assert.equal(extractBenefitCallbackTrackId({ trackId: "top-level" }), "top-level");
  } finally {
    process.env.BENEFIT_GATEWAY_KEY = prevKey;
  }
});
