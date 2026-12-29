import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";

const originalFetch = globalThis.fetch;
const originalRecaptchaSecret = process.env.RECAPTCHA_SECRET_KEY;

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

test("POST /api/partner-enquiries rejects invalid payload", async () => {
  const response = await request(app)
    .post("/api/partner-enquiries")
    .set("Origin", allowedOrigin)
    .send({ name: "A", email: "not-an-email", sponsorshipGoal: "short" })
    .expect(400);
  assert.ok(response.body.error);
});

test("POST /api/partner-enquiries creates enquiry", async () => {
  const response = await request(app)
    .post("/api/partner-enquiries")
    .set("Origin", allowedOrigin)
    .send({
      name: "Test Partner",
      company: "Test Co",
      email: `partner-${Date.now()}@example.com`,
      phone: "+973 1234",
      sponsorshipGoal: "We want court branding and event activation for the 2026 season."
    })
    .expect(201);

  assert.equal(response.body.status, "NEW");
  assert.equal(response.body.name, "Test Partner");
  assert.ok(response.body.id);
});

test("GET /api/partner-enquiries requires admin auth", async () => {
  const response = await request(app).get("/api/partner-enquiries").expect(401);
  assert.equal(response.body.error, "Authentication required");
});

test("POST /api/partner-enquiries rejects failed CAPTCHA when secret configured", async () => {
  process.env.RECAPTCHA_SECRET_KEY = "test-secret";
  globalThis.fetch = async () => ({
    json: async () => ({ success: false, "error-codes": ["invalid-input-response"] })
  });

  const response = await request(app)
    .post("/api/partner-enquiries")
    .set("Origin", allowedOrigin)
    .send({
      name: "Test Partner",
      email: `partner-captcha-${Date.now()}@example.com`,
      sponsorshipGoal: "We want court branding and event activation for the 2026 season.",
      captchaToken: "invalid-token"
    })
    .expect(400);

  assert.equal(response.body.error, "CAPTCHA verification failed");
});

test("POST /api/partner-enquiries accepts enquiry when CAPTCHA verifies", async () => {
  process.env.RECAPTCHA_SECRET_KEY = "test-secret";
  globalThis.fetch = async () => ({
    json: async () => ({ success: true })
  });

  const response = await request(app)
    .post("/api/partner-enquiries")
    .set("Origin", allowedOrigin)
    .send({
      name: "Test Partner CAPTCHA",
      email: `partner-captcha-ok-${Date.now()}@example.com`,
      sponsorshipGoal: "We want court branding and event activation for the 2026 season.",
      captchaToken: "valid-token"
    })
    .expect(201);

  assert.equal(response.body.status, "NEW");
  assert.equal(response.body.name, "Test Partner CAPTCHA");
});

function restorePartnerEnquiryTestEnv() {
  globalThis.fetch = originalFetch;
  if (originalRecaptchaSecret === undefined) {
    delete process.env.RECAPTCHA_SECRET_KEY;
  } else {
    process.env.RECAPTCHA_SECRET_KEY = originalRecaptchaSecret;
  }
}

test.afterEach(() => {
  restorePartnerEnquiryTestEnv();
});
