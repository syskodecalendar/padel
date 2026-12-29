import test from "node:test";
import assert from "node:assert/strict";
import { EazyApplePayGateway } from "../src/payments/gateways/EazyApplePayGateway.js";

const gateway = new EazyApplePayGateway();

function setApplePayEnv() {
  process.env.EAZY_APPLE_PAY_ENABLED = "true";
  process.env.EAZY_GATEWAY_MERCHANT_ID = "40022704";
  process.env.EAZY_GATEWAY_API_PASSWORD = "api-pass-secret";
  process.env.EAZY_GATEWAY_BASE_URL = "https://eazy.test";
  process.env.EAZY_GATEWAY_API_VERSION = "81";
  process.env.EAZY_GATEWAY_RETURN_URL = "https://api.test/api/payments/eazy-gateway/return";
  process.env.EAZY_GATEWAY_MERCHANT_NAME = "Padel Tour Club";
  process.env.EAZY_GATEWAY_MERCHANT_URL = "https://padeltourclub.com";
}

test("EazyApplePayGateway reports APPLE_PAY provider", () => {
  assert.equal(gateway.provider, "APPLE_PAY");
});

test("EazyApplePayGateway.init POSTs INITIATE_CHECKOUT via shared MPGS client", async () => {
  const prev = { ...process.env };
  setApplePayEnv();

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    assert.equal(
      url,
      "https://eazy.test/api/rest/version/81/merchant/40022704/session"
    );
    assert.equal(opts.method, "POST");
    const body = JSON.parse(opts.body);
    assert.equal(body.apiOperation, "INITIATE_CHECKOUT");
    assert.equal(body.order.id, "track-apple-1");
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        result: "SUCCESS",
        successIndicator: "ind-apple",
        session: { id: "SESSIONAPPLE", version: "v1" }
      })
    };
  };

  try {
    const result = await gateway.init({
      trackId: "track-apple-1",
      amountMinor: 1300n,
      currencyCode: "BHD",
      bookingId: "booking-apple"
    });
    assert.equal(result.mode, "redirect");
    assert.match(result.redirectUrl, /SESSIONAPPLE/);
    assert.equal(result.sessionParams.successIndicator, "ind-apple");
  } finally {
    globalThis.fetch = originalFetch;
    process.env = prev;
  }
});

test("EazyApplePayGateway.init rejects when Apple Pay flag is off", async () => {
  const prev = { ...process.env };
  process.env.EAZY_APPLE_PAY_ENABLED = "false";
  process.env.EAZY_GATEWAY_MERCHANT_ID = "40022704";
  process.env.EAZY_GATEWAY_API_PASSWORD = "api-pass";
  process.env.EAZY_GATEWAY_BASE_URL = "https://eazy.test";

  try {
    await assert.rejects(
      () => gateway.init({ trackId: "t1", amountMinor: 100n, currencyCode: "BHD" }),
      /not configured/i
    );
  } finally {
    process.env = prev;
  }
});

test("EazyApplePayGateway inherits MPGS callback handling", async () => {
  const processed = await gateway.processCallback({
    trackId: "track-apple-ok",
    resultIndicator: "ind-match",
    _successIndicator: "ind-match"
  });
  assert.equal(processed.success, true);
  assert.equal(processed.trackId, "track-apple-ok");
});
