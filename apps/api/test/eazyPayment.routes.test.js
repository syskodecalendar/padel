import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { memberAuthHeaders } from "./helpers/authHeaders.js";

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

function setEazyEnv() {
  process.env.EAZY_GATEWAY_ENABLED = "true";
  process.env.EAZY_GATEWAY_MERCHANT_ID = "40022704";
  process.env.EAZY_GATEWAY_API_PASSWORD = "api-pass";
  process.env.EAZY_GATEWAY_BASE_URL = "https://eazy.test";
  process.env.EAZY_GATEWAY_API_VERSION = "81";
  process.env.EAZY_GATEWAY_RETURN_URL = "https://api.test/api/payments/eazy-gateway/return";
  process.env.API_PUBLIC_BASE_URL = "https://api.test";
  process.env.FRONTEND_URL = allowedOrigin;
}

test("POST /payments/eazy-gateway/init requires auth", async () => {
  const response = await request(app)
    .post("/api/payments/eazy-gateway/init")
    .send({ paymentId: "00000000-0000-0000-0000-000000000000" });
  assert.ok([401, 403].includes(response.status));
});

test("eazy gateway browser return redirects to member SPA", async () => {
  setEazyEnv();
  const response = await request(app)
    .get("/api/payments/eazy-gateway/return?trackId=track-eazy-1&resultIndicator=bad");
  assert.equal(response.status, 302);
  assert.match(response.headers.location, /\/booking\/payment\/return/);
  assert.match(response.headers.location, /trackId=track-eazy-1/);
});

test("eazy gateway return finalizes success when indicators match", async () => {
  setEazyEnv();
  let member;
  try {
    member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  } catch {
    assert.ok(true, "skipped: database unavailable");
    return;
  }
  const trackId = `eazy-ok-${Date.now()}`;
  const booking = await prisma.booking.findFirst({
    where: { userId: member?.id },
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
      userId: member.id,
      amount: booking.totalAmount,
      amountMinor: booking.totalMinor,
      currency: booking.currencyCode,
      currencyCode: booking.currencyCode,
      provider: "EAZY_GATEWAY",
      providerRef: trackId,
      method: "CARD",
      status: "PENDING",
      trackId,
      lifecycleStatus: "INITIATED",
      gatewayMetadata: { successIndicator: "ind-match" }
    },
    update: {
      status: "PENDING",
      trackId,
      provider: "EAZY_GATEWAY",
      method: "CARD",
      lifecycleStatus: "INITIATED",
      gatewayMetadata: { successIndicator: "ind-match" }
    }
  });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/order/")) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          result: "SUCCESS",
          order: { id: trackId, status: "CAPTURED", amount: String(booking.totalAmount), currency: "BHD" }
        })
      };
    }
    throw new Error(`unexpected fetch: ${url}`);
  };

  try {
    const response = await request(app)
      .get(`/api/payments/eazy-gateway/return?trackId=${trackId}&resultIndicator=ind-match`);
    assert.equal(response.status, 302);
    assert.match(response.headers.location, /outcome=success/);

    const updated = await prisma.payment.findUnique({ where: { id: payment.id } });
    assert.equal(updated?.status, "CONFIRMED");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("POST /payments/eazy-gateway/init returns redirect URL for pending payment", async () => {
  setEazyEnv();
  let member;
  try {
    member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  } catch {
    assert.ok(true, "skipped: database unavailable");
    return;
  }
  if (!member) {
    assert.ok(true, "skipped: no member");
    return;
  }

  const trackId = `eazy-init-${Date.now()}`;
  const payment = await prisma.payment.create({
    data: {
      clubId: member.clubId,
      userId: member.id,
      amount: 5,
      amountMinor: 500n,
      currency: "BHD",
      currencyCode: "BHD",
      provider: "EAZY_GATEWAY",
      providerRef: trackId,
      method: "CARD",
      status: "PENDING",
      trackId,
      lifecycleStatus: "CREATED"
    }
  });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({
      result: "SUCCESS",
      successIndicator: "ind-init",
      session: { id: "SESSION-INIT", version: "v9" }
    })
  });

  try {
    const headers = memberAuthHeaders(member);
    const response = await request(app)
      .post("/api/payments/eazy-gateway/init")
      .set(headers)
      .send({ paymentId: payment.id });
    assert.equal(response.status, 200);
    assert.equal(response.body.mode, "redirect");
    assert.match(response.body.redirectUrl, /checkout\/pay\/SESSION-INIT/);
    assert.equal(response.body.trackId, trackId);

    const updated = await prisma.payment.findUnique({ where: { id: payment.id } });
    assert.equal(updated?.gatewayMetadata?.successIndicator, "ind-init");
  } finally {
    globalThis.fetch = originalFetch;
    await prisma.payment.delete({ where: { id: payment.id } }).catch(() => undefined);
  }
});
