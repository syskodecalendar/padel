import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";

test("GET /api/settings/public returns websiteLanguage without auth", async () => {
  const response = await request(app).get("/api/settings/public").expect(200);
  assert.equal(typeof response.body.websiteLanguage, "string");
  assert.equal(typeof response.body.bookingsOpen, "boolean");
  assert.equal(typeof response.body.paymentOptions, "object");
  assert.equal(typeof response.body.paymentOptions.CASH_ON_ARRIVAL, "boolean");
  assert.equal(typeof response.body.paymentOptions.BENEFIT_GATEWAY, "boolean");
  assert.equal(response.body.cashOnlyPayments, undefined);
  assert.ok(["en", "ar"].includes(response.body.websiteLanguage) || response.body.websiteLanguage.length >= 2);
});
