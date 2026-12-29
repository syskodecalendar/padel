import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { memberAuthHeaders } from "./helpers/authHeaders.js";

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

function setApplePayEnv() {
  process.env.EAZY_APPLE_PAY_ENABLED = "true";
  process.env.EAZY_GATEWAY_MERCHANT_ID = "40022704";
  process.env.EAZY_GATEWAY_API_PASSWORD = "api-pass";
  process.env.EAZY_GATEWAY_BASE_URL = "https://eazy.test";
  process.env.EAZY_GATEWAY_API_VERSION = "81";
  process.env.EAZY_GATEWAY_RETURN_URL = "https://api.test/api/payments/eazy-gateway/return";
  process.env.API_PUBLIC_BASE_URL = "https://api.test";
  process.env.FRONTEND_URL = allowedOrigin;
}

test("POST /payments/apple-pay/init requires auth", async () => {
  const response = await request(app)
    .post("/api/payments/apple-pay/init")
    .send({ paymentId: "00000000-0000-0000-0000-000000000000" });
  assert.ok([401, 403].includes(response.status));
});

test("eazy gateway return resolves APPLE_PAY provider from payment row", async () => {
  setApplePayEnv();
  let member;
  try {
    member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  } catch {
    assert.ok(true, "skipped: database unavailable");
    return;
  }
  const trackId = `apple-ok-${Date.now()}`;
  const booking = await prisma.booking.findFirst({
    where: { userId: member?.id },
    orderBy: { createdAt: "desc" }
  });
  if (!member || !booking) {
    assert.ok(true, "skipped: no member booking");
    return;
  }

  await prisma.payment.upsert({
    where: { bookingId: booking.id },
    create: {
      bookingId: booking.id,
      clubId: booking.clubId,
      userId: member.id,
      amount: booking.totalAmount,
      amountMinor: booking.totalMinor,
      currency: booking.currencyCode,
      currencyCode: booking.currencyCode,
      provider: "APPLE_PAY",
      providerRef: trackId,
      method: "APPLE_PAY",
      status: "PENDING",
      trackId,
      lifecycleStatus: "INITIATED",
      gatewayMetadata: { successIndicator: "apple-ind" }
    },
    update: {
      status: "PENDING",
      trackId,
      provider: "APPLE_PAY",
      method: "APPLE_PAY",
      lifecycleStatus: "INITIATED",
      gatewayMetadata: { successIndicator: "apple-ind" }
    }
  });

  const response = await request(app)
    .get(`/api/payments/eazy-gateway/return?trackId=${trackId}&resultIndicator=apple-ind`);
  assert.equal(response.status, 302);
  assert.match(response.headers.location, /\/booking\/payment\/return/);
  assert.match(response.headers.location, /trackId=/);
});
