import test from "node:test";
import assert from "node:assert/strict";
import {
  EazyGateway,
  classifyEazyGatewayResult,
  mapEazyCallbackOutcome
} from "../src/payments/gateways/EazyGateway.js";

const gateway = new EazyGateway();

function setEazyEnv() {
  process.env.EAZY_GATEWAY_ENABLED = "true";
  process.env.EAZY_GATEWAY_MERCHANT_ID = "40022704";
  process.env.EAZY_GATEWAY_API_PASSWORD = "api-pass-secret";
  process.env.EAZY_GATEWAY_BASE_URL = "https://eazy.test";
  process.env.EAZY_GATEWAY_API_VERSION = "81";
  process.env.EAZY_GATEWAY_RETURN_URL = "https://api.test/api/payments/eazy-gateway/return";
  process.env.EAZY_GATEWAY_MERCHANT_NAME = "Padel Tour Club";
  process.env.EAZY_GATEWAY_MERCHANT_URL = "https://padeltourclub.com";
}

test("EazyGateway.init POSTs INITIATE_CHECKOUT and returns checkout URL", async () => {
  const prev = { ...process.env };
  setEazyEnv();

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    assert.equal(
      url,
      "https://eazy.test/api/rest/version/81/merchant/40022704/session"
    );
    assert.equal(opts.method, "POST");
    assert.match(opts.headers.Authorization, /^Basic /);
    const body = JSON.parse(opts.body);
    assert.equal(body.apiOperation, "INITIATE_CHECKOUT");
    assert.equal(body.order.id, "track-001");
    assert.equal(body.order.amount, "13.000");
    assert.equal(body.order.currency, "BHD");
    assert.equal(body.interaction.operation, "PURCHASE");
    assert.match(body.interaction.returnUrl, /trackId=track-001/);
    assert.equal(body.customer.email, "member@test.com");
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        result: "SUCCESS",
        successIndicator: "ind-abc",
        session: { id: "SESSION0001", version: "v1" }
      })
    };
  };

  try {
    const result = await gateway.init({
      trackId: "track-001",
      merchantOrderId: "booking-001",
      amount: 13,
      amountMinor: 1300n,
      currencyCode: "BHD",
      customerId: "user-1",
      customerEmail: "member@test.com",
      bookingId: "booking-001",
      clubId: "club-1",
      correlationId: "corr-1"
    });
    assert.equal(result.mode, "redirect");
    assert.equal(
      result.redirectUrl,
      "https://eazy.test/checkout/pay/SESSION0001?checkoutVersion=v1"
    );
    assert.equal(result.sessionParams.successIndicator, "ind-abc");
    assert.equal(result.sessionParams.sessionId, "SESSION0001");
  } finally {
    globalThis.fetch = originalFetch;
    process.env = prev;
  }
});

test("EazyGateway.processCallback matches resultIndicator to successIndicator", async () => {
  const processed = await gateway.processCallback({
    trackId: "track-99",
    resultIndicator: "ind-ok",
    _successIndicator: "ind-ok",
    "session.id": "SESSION99"
  });
  assert.equal(processed.success, true);
  assert.equal(processed.providerStatus, "CAPTURED");
  assert.equal(processed.trackId, "track-99");
});

test("EazyGateway.processCallback fails on indicator mismatch", async () => {
  const processed = await gateway.processCallback({
    trackId: "track-fail",
    resultIndicator: "bad",
    _successIndicator: "good"
  });
  assert.equal(processed.success, false);
  assert.equal(processed.providerStatus, "FAILED");
});

test("EazyGateway.inquiry parses CAPTURED order", async () => {
  const prev = { ...process.env };
  setEazyEnv();

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.equal(url, "https://eazy.test/api/rest/version/81/merchant/40022704/order/track-42");
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        result: "SUCCESS",
        order: { id: "track-42", status: "CAPTURED", amount: "10.000", currency: "BHD" }
      })
    };
  };

  try {
    const inquiry = await gateway.inquiry({ trackId: "track-42" });
    assert.equal(inquiry.success, true);
    assert.equal(inquiry.providerStatus, "CAPTURED");
    assert.equal(inquiry.gatewayMetadata.amount, "10.000");
  } finally {
    globalThis.fetch = originalFetch;
    process.env = prev;
  }
});

test("classifyEazyGatewayResult maps MPGS outcomes", () => {
  assert.equal(classifyEazyGatewayResult("CAPTURED", ""), "success");
  assert.equal(classifyEazyGatewayResult("PAID", ""), "success");
  assert.equal(classifyEazyGatewayResult("CANCELLED", ""), "user_cancelled");
  assert.equal(classifyEazyGatewayResult("DECLINED", ""), "declined");
  assert.equal(mapEazyCallbackOutcome("user_cancelled", false), "cancelled");
  assert.equal(mapEazyCallbackOutcome("success", true), "success");
});
