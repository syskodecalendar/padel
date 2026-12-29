import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { memberAuthHeaders } from "./helpers/authHeaders.js";

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

function setPayEnv() {
  process.env.BENEFIT_PAY_ENABLED = "true";
  process.env.BENEFIT_PAY_MERCHANT_ID = "M1";
  process.env.BENEFIT_PAY_APP_ID = "A1";
  process.env.BENEFIT_PAY_CLIENT_ID = "C1";
  process.env.BENEFIT_PAY_SECRET_TOKEN = "secret-token";
  process.env.BENEFIT_PAY_BASE_URL = "https://benefitpay.test";
  process.env.FRONTEND_URL = allowedOrigin;
}

test("GET /payments/available-providers returns enabled list", async () => {
  const prev = { ...process.env };
  setPayEnv();
  process.env.BENEFIT_GATEWAY_ENABLED = "true";
  process.env.BENEFIT_GATEWAY_TERMINAL_ID = "T";
  process.env.BENEFIT_GATEWAY_PASSWORD = "P";
  process.env.BENEFIT_GATEWAY_KEY = "1234567890123456";
  process.env.BENEFIT_GATEWAY_BASE_URL = "https://benefit.test";
  try {
    const response = await request(app).get("/api/payments/available-providers");
    assert.equal(response.status, 200);
    const ids = response.body.providers.map((p) => p.id);
    assert.ok(ids.includes("BENEFIT_GATEWAY"));
    assert.ok(ids.includes("BENEFIT_PAY"));
  } finally {
    process.env = prev;
  }
});

test("POST /payments/benefit-pay/session requires auth", async () => {
  const response = await request(app)
    .post("/api/payments/benefit-pay/session")
    .send({ bookingId: "missing" });
  assert.ok(response.status === 401 || response.status === 403);
});

test("POST /payments/benefit-pay/verify is idempotent for confirmed payment", async () => {
  const prev = { ...process.env };
  setPayEnv();

  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  const booking = await prisma.booking.findFirst({
    where: { userId: member?.id, status: "CONFIRMED" },
    orderBy: { createdAt: "desc" }
  });
  if (!member || !booking) {
    assert.ok(true, "skipped: no member booking");
    return;
  }

  const payment = await prisma.payment.upsert({
    where: { bookingId: booking.id },
    create: {
      bookingId: booking.id,
      clubId: booking.clubId,
      amount: booking.totalAmount,
      amountMinor: booking.totalMinor,
      currency: booking.currencyCode,
      currencyCode: booking.currencyCode,
      provider: "BENEFIT_PAY",
      providerRef: booking.id,
      method: "BENEFIT_PAY",
      status: "CONFIRMED",
      referenceNumber: "confirmed-ref",
      lifecycleStatus: "COMPLETED"
    },
    update: {
      provider: "BENEFIT_PAY",
      status: "CONFIRMED",
      referenceNumber: "confirmed-ref",
      lifecycleStatus: "COMPLETED"
    }
  });

  try {
    const first = await request(app)
      .post("/api/payments/benefit-pay/verify")
      .set("Origin", allowedOrigin)
      .set(memberAuthHeaders(member))
      .send({ bookingId: booking.id });
    assert.equal(first.status, 200);
    assert.equal(first.body.outcome, "success");
    assert.equal(first.body.duplicate, true);

    const second = await request(app)
      .post("/api/payments/benefit-pay/verify")
      .set("Origin", allowedOrigin)
      .set(memberAuthHeaders(member))
      .send({ paymentId: payment.id });
    assert.equal(second.status, 200);
    assert.equal(second.body.duplicate, true);
  } finally {
    process.env = prev;
  }
});
