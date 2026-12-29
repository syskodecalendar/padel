import test from "node:test";
import assert from "node:assert/strict";
import {
  verifyRecaptchaToken,
  resetRecaptchaDevSkipLog
} from "../src/services/recaptchaService.js";

const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;

function restoreEnv() {
  process.env = { ...originalEnv };
  globalThis.fetch = originalFetch;
  resetRecaptchaDevSkipLog();
}

test("verifyRecaptchaToken skips when secret unset in non-production", async () => {
  restoreEnv();
  process.env.NODE_ENV = "test";
  delete process.env.RECAPTCHA_SECRET_KEY;

  const result = await verifyRecaptchaToken(null);
  assert.equal(result.ok, true);
});

test("verifyRecaptchaToken returns 503 when secret unset in production", async () => {
  restoreEnv();
  process.env.NODE_ENV = "production";
  delete process.env.RECAPTCHA_SECRET_KEY;

  const result = await verifyRecaptchaToken("token");
  assert.equal(result.ok, false);
  assert.equal(result.status, 503);
  assert.equal(result.error, "CAPTCHA not configured");
});

test("verifyRecaptchaToken returns 400 when token missing and secret set", async () => {
  restoreEnv();
  process.env.NODE_ENV = "test";
  process.env.RECAPTCHA_SECRET_KEY = "test-secret";

  const result = await verifyRecaptchaToken("");
  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
  assert.equal(result.error, "CAPTCHA verification failed");
});

test("verifyRecaptchaToken calls Google siteverify when secret set", async () => {
  restoreEnv();
  process.env.NODE_ENV = "test";
  process.env.RECAPTCHA_SECRET_KEY = "test-secret";

  let capturedUrl;
  let capturedBody;
  globalThis.fetch = async (url, init) => {
    capturedUrl = url;
    capturedBody = init?.body;
    return {
      json: async () => ({ success: true })
    };
  };

  const result = await verifyRecaptchaToken("response-token");
  assert.equal(result.ok, true);
  assert.equal(capturedUrl, "https://www.google.com/recaptcha/api/siteverify");
  assert.match(String(capturedBody), /secret=test-secret/);
  assert.match(String(capturedBody), /response=response-token/);
});

test("verifyRecaptchaToken returns 400 when Google reports failure", async () => {
  restoreEnv();
  process.env.NODE_ENV = "test";
  process.env.RECAPTCHA_SECRET_KEY = "test-secret";

  globalThis.fetch = async () => ({
    json: async () => ({ success: false, "error-codes": ["invalid-input-response"] })
  });

  const result = await verifyRecaptchaToken("bad-token");
  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
  assert.deepEqual(result.errorCodes, ["invalid-input-response"]);
});

test.after(() => {
  restoreEnv();
});
