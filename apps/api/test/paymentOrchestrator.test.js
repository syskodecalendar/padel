import test from "node:test";
import assert from "node:assert/strict";
import { resolvePaymentIntent, buildBenefitGatewayRedirectBody } from "../src/payments/services/paymentOrchestrator.js";
import { resetPaymentMetricsForTests } from "../src/payments/services/paymentMetrics.js";
import { resolveOnlineProvider } from "../src/payments/gateways/gatewayRegistry.js";

function clearBenefitEnv() {
  process.env.NODE_ENV = "test";
  process.env.BENEFIT_GATEWAY_ENABLED = "false";
  process.env.BENEFIT_PAY_ENABLED = "false";
  process.env.EAZY_GATEWAY_ENABLED = "false";
  process.env.EAZY_APPLE_PAY_ENABLED = "false";
  process.env.BENEFIT_ENABLED = "false";
  process.env.PAYMENT_PROVIDER = "mock";
  for (const key of [
    "BENEFIT_GATEWAY_TERMINAL_ID",
    "BENEFIT_GATEWAY_PASSWORD",
    "BENEFIT_GATEWAY_KEY",
    "BENEFIT_GATEWAY_BASE_URL",
    "BENEFIT_TERMINAL_ID",
    "BENEFIT_PASSWORD",
    "BENEFIT_KEY",
    "BENEFIT_BASE_URL",
    "BENEFIT_PAY_MERCHANT_ID",
    "BENEFIT_PAY_APP_ID",
    "BENEFIT_PAY_CLIENT_ID",
    "BENEFIT_PAY_SECRET_TOKEN",
    "BENEFIT_PAY_BASE_URL",
    "EAZY_GATEWAY_MERCHANT_ID",
    "EAZY_GATEWAY_API_PASSWORD",
    "EAZY_GATEWAY_BASE_URL"
  ]) {
    process.env[key] = "";
  }
}

function setEazyEnv() {
  process.env.EAZY_GATEWAY_ENABLED = "true";
  process.env.EAZY_GATEWAY_MERCHANT_ID = "40022704";
  process.env.EAZY_GATEWAY_API_PASSWORD = "api-pass";
  process.env.EAZY_GATEWAY_BASE_URL = "https://eazy.test";
  process.env.EAZY_GATEWAY_RETURN_URL = "https://api.test/api/payments/eazy-gateway/return";
}

function setApplePayEnv() {
  process.env.EAZY_APPLE_PAY_ENABLED = "true";
  process.env.EAZY_GATEWAY_MERCHANT_ID = "40022704";
  process.env.EAZY_GATEWAY_API_PASSWORD = "api-pass";
  process.env.EAZY_GATEWAY_BASE_URL = "https://eazy.test";
  process.env.EAZY_GATEWAY_RETURN_URL = "https://api.test/api/payments/eazy-gateway/return";
}

function setGatewayEnv() {
  process.env.BENEFIT_GATEWAY_ENABLED = "true";
  process.env.BENEFIT_GATEWAY_TERMINAL_ID = "T";
  process.env.BENEFIT_GATEWAY_PASSWORD = "P";
  process.env.BENEFIT_GATEWAY_KEY = "1234567890123456";
  process.env.BENEFIT_GATEWAY_BASE_URL = "https://benefit.test";
}

function setPayEnv() {
  process.env.BENEFIT_PAY_ENABLED = "true";
  process.env.BENEFIT_PAY_MERCHANT_ID = "M1";
  process.env.BENEFIT_PAY_APP_ID = "A1";
  process.env.BENEFIT_PAY_CLIENT_ID = "C1";
  process.env.BENEFIT_PAY_SECRET_TOKEN = "secret-token";
  process.env.BENEFIT_PAY_BASE_URL = "https://benefitpay.test";
}

test("resolvePaymentIntent uses mock when no providers enabled", async () => {
  const prev = { ...process.env };
  clearBenefitEnv();
  resetPaymentMetricsForTests();
  try {
    const result = await resolvePaymentIntent({
      amount: 20,
      currency: "BHD",
      bookingId: "b1",
      paymentMethod: "ONLINE"
    });
    assert.equal(result.status, "CONFIRMED");
    assert.equal(result.requiresCheckout, false);
  } finally {
    process.env = prev;
  }
});

test("resolvePaymentIntent returns PENDING gateway intent when only gateway enabled", async () => {
  const prev = { ...process.env };
  clearBenefitEnv();
  setGatewayEnv();
  resetPaymentMetricsForTests();
  try {
    const result = await resolvePaymentIntent({
      amount: 20,
      currency: "BHD",
      bookingId: "b2",
      paymentMethod: "ONLINE"
    });
    assert.equal(result.status, "PENDING");
    assert.equal(result.provider, "BENEFIT_GATEWAY");
    assert.equal(result.method, "BENEFIT_GATEWAY");
    assert.equal(result.requiresRedirect, true);
    assert.ok(result.trackId);
  } finally {
    process.env = prev;
  }
});

test("resolvePaymentIntent selects BenefitPay when requested and both enabled", async () => {
  const prev = { ...process.env };
  clearBenefitEnv();
  setGatewayEnv();
  setPayEnv();
  try {
    const result = await resolvePaymentIntent({
      amount: 20,
      currency: "BHD",
      bookingId: "b-pay",
      paymentMethod: "ONLINE",
      onlinePaymentProvider: "BENEFIT_PAY"
    });
    assert.equal(result.provider, "BENEFIT_PAY");
    assert.equal(result.method, "BENEFIT_PAY");
    assert.equal(result.requiresRedirect, false);
    assert.equal(result.requiresCheckout, true);
  } finally {
    process.env = prev;
  }
});

test("resolveOnlineProvider requires choice when both enabled", () => {
  const prev = { ...process.env };
  clearBenefitEnv();
  setGatewayEnv();
  setPayEnv();
  try {
    const resolution = resolveOnlineProvider(null);
    assert.equal(resolution.error, "PROVIDER_REQUIRED");
    assert.deepEqual(resolution.availableProviders, ["BENEFIT_GATEWAY", "BENEFIT_PAY"]);
  } finally {
    process.env = prev;
  }
});

test("resolvePaymentIntent cash on arrival unchanged", async () => {
  const prev = { ...process.env };
  setGatewayEnv();
  try {
    const result = await resolvePaymentIntent({
      amount: 20,
      currency: "BHD",
      bookingId: "b3",
      paymentMethod: "CASH_ON_ARRIVAL"
    });
    assert.equal(result.status, "PENDING");
    assert.equal(result.method, "CASH_ON_ARRIVAL");
    assert.equal(result.requiresRedirect, false);
  } finally {
    process.env = prev;
  }
});

test("resolvePaymentIntent selects Eazy when requested and enabled", async () => {
  const prev = { ...process.env };
  clearBenefitEnv();
  setEazyEnv();
  try {
    const result = await resolvePaymentIntent({
      amount: 20,
      currency: "BHD",
      bookingId: "b-eazy",
      paymentMethod: "ONLINE",
      onlinePaymentProvider: "EAZY_GATEWAY"
    });
    assert.equal(result.provider, "EAZY_GATEWAY");
    assert.equal(result.method, "CARD");
    assert.equal(result.requiresRedirect, true);
    assert.ok(result.trackId);
  } finally {
    process.env = prev;
  }
});

test("resolveOnlineProvider lists Apple Pay when all four enabled", () => {
  const prev = { ...process.env };
  clearBenefitEnv();
  setGatewayEnv();
  setPayEnv();
  setEazyEnv();
  setApplePayEnv();
  try {
    const resolution = resolveOnlineProvider(null);
    assert.equal(resolution.error, "PROVIDER_REQUIRED");
    assert.deepEqual(resolution.availableProviders, [
      "BENEFIT_GATEWAY",
      "BENEFIT_PAY",
      "EAZY_GATEWAY",
      "APPLE_PAY"
    ]);
  } finally {
    process.env = prev;
  }
});

test("resolvePaymentIntent selects Apple Pay when requested and enabled", async () => {
  const prev = { ...process.env };
  clearBenefitEnv();
  setApplePayEnv();
  try {
    const result = await resolvePaymentIntent({
      amount: 20,
      currency: "BHD",
      bookingId: "b-apple",
      paymentMethod: "ONLINE",
      onlinePaymentProvider: "APPLE_PAY"
    });
    assert.equal(result.provider, "APPLE_PAY");
    assert.equal(result.method, "APPLE_PAY");
    assert.equal(result.requiresRedirect, true);
    assert.ok(result.trackId);
  } finally {
    process.env = prev;
  }
});

test("resolveOnlineProvider lists Eazy when all three enabled", () => {
  const prev = { ...process.env };
  clearBenefitEnv();
  setGatewayEnv();
  setPayEnv();
  setEazyEnv();
  try {
    const resolution = resolveOnlineProvider(null);
    assert.equal(resolution.error, "PROVIDER_REQUIRED");
    assert.deepEqual(resolution.availableProviders, [
      "BENEFIT_GATEWAY",
      "BENEFIT_PAY",
      "EAZY_GATEWAY"
    ]);
  } finally {
    process.env = prev;
  }
});

test("buildBenefitGatewayRedirectBody returns API browser-return hop (not static member site)", () => {
  const prev = {
    FRONTEND_URL: process.env.FRONTEND_URL,
    API_PUBLIC_BASE_URL: process.env.API_PUBLIC_BASE_URL
  };
  process.env.FRONTEND_URL = "https://padeltourclub.com";
  process.env.API_PUBLIC_BASE_URL = "https://api.padeltourclub.com";
  try {
    const body = buildBenefitGatewayRedirectBody("track-123", "success", "BENEFIT_GATEWAY", {
      bookingId: "booking-456"
    });
    assert.equal(
      body,
      "REDIRECT=https://api.padeltourclub.com/api/payments/benefit-gateway/return?outcome=success&trackId=track-123&bookingId=booking-456"
    );
  } finally {
    process.env.FRONTEND_URL = prev.FRONTEND_URL;
    process.env.API_PUBLIC_BASE_URL = prev.API_PUBLIC_BASE_URL;
  }
});
