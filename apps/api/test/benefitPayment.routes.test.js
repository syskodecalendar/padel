import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { memberAuthHeaders } from "./helpers/authHeaders.js";
import { encryptTrandata } from "../src/payments/encryption/benefitEncryption.js";
import { resetPaymentMetricsForTests, getPaymentMetricsSnapshot } from "../src/payments/services/paymentMetrics.js";

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

const TEST_KEY = "12345678901234567890123456789012";

function setBenefitEnv() {
  process.env.BENEFIT_GATEWAY_ENABLED = "true";
  process.env.BENEFIT_GATEWAY_TERMINAL_ID = "TERM001";
  process.env.BENEFIT_GATEWAY_PASSWORD = "pass";
  process.env.BENEFIT_GATEWAY_KEY = TEST_KEY;
  process.env.BENEFIT_GATEWAY_BASE_URL = "https://benefit.test";
  process.env.BENEFIT_GATEWAY_RESPONSE_URL = "https://localhost/api/payments/benefit-gateway/response";
  process.env.BENEFIT_GATEWAY_ERROR_URL = "https://localhost/api/payments/benefit-gateway/error";
  process.env.API_PUBLIC_BASE_URL = "https://api.test";
  process.env.FRONTEND_URL = allowedOrigin;
}

test("GET /payments/status/:trackId requires auth", async () => {
  const response = await request(app).get("/api/payments/status/missing-track");
  assert.equal(response.status, 401);
});

test("benefit gateway browser return accepts POST and redirects to member SPA", async () => {
  setBenefitEnv();
  const response = await request(app)
    .post("/api/payments/benefit-gateway/return")
    .type("form")
    .send({ trackId: "track-post-1", outcome: "success" });
  assert.equal(response.status, 302);
  assert.match(response.headers.location, /\/booking\/payment\/return/);
  assert.match(response.headers.location, /trackId=track-post-1/);
  assert.match(response.headers.location, /outcome=success/);
});

test("benefit gateway browser return accepts GET", async () => {
  setBenefitEnv();
  const response = await request(app)
    .get("/api/payments/benefit-gateway/return?trackId=track-get-1&outcome=failed");
  assert.equal(response.status, 302);
  assert.match(response.headers.location, /outcome=failed/);
});

test("benefit gateway browser return maps cancelled outcome to SPA", async () => {
  setBenefitEnv();
  const response = await request(app)
    .get("/api/payments/benefit-gateway/return?trackId=track-cancel&outcome=cancelled&bookingId=booking-1");
  assert.equal(response.status, 302);
  assert.match(response.headers.location, /outcome=cancelled/);
  assert.match(response.headers.location, /bookingId=booking-1/);
});

test("benefit error callback finalizes CANCELED payment", async () => {
  setBenefitEnv();
  resetPaymentMetricsForTests();

  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  const trackId = `cancel-${Date.now()}`;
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
      provider: "BENEFIT_GATEWAY",
      providerRef: trackId,
      method: "BENEFIT_GATEWAY",
      status: "PENDING",
      trackId,
      merchantOrderId: booking.id,
      lifecycleStatus: "INITIATED"
    },
    update: {
      status: "PENDING",
      trackId,
      providerRef: trackId,
      lifecycleStatus: "INITIATED",
      method: "BENEFIT_GATEWAY",
      provider: "BENEFIT_GATEWAY"
    }
  });

  const trandata = encryptTrandata({
    result: "CANCELED",
    trackid: trackId,
    errortext: "User canceled",
    udf2: booking.id
  }, TEST_KEY);

  const response = await request(app)
    .post("/api/payments/benefit-gateway/error")
    .type("form")
    .send({ trandata });
  assert.equal(response.status, 200);
  assert.match(response.text, /^REDIRECT=/);
  assert.match(response.text, /outcome=cancelled/);
  assert.match(response.text, /bookingId=/);

  const updated = await prisma.payment.findUnique({ where: { id: payment.id } });
  assert.equal(updated.status, "CANCELLED");
});

test("benefit callback is idempotent for duplicate CAPTURED", async () => {
  setBenefitEnv();
  resetPaymentMetricsForTests();

  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  const trackId = `test-${Date.now()}`;
  const booking = await prisma.booking.findFirst({
    where: { userId: member?.id, status: "CONFIRMED" },
    orderBy: { createdAt: "desc" }
  });
  if (!member || !booking) {
    assert.ok(true, "skipped: no member booking");
    return;
  }

  let payment = await prisma.payment.findUnique({ where: { bookingId: booking.id } });
  if (!payment) {
    payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        clubId: booking.clubId,
        amount: booking.totalAmount,
        amountMinor: booking.totalMinor,
        currency: booking.currencyCode,
        currencyCode: booking.currencyCode,
        provider: "BENEFIT_GATEWAY",
        providerRef: trackId,
        method: "BENEFIT_GATEWAY",
        status: "PENDING",
        trackId,
        merchantOrderId: booking.id,
        lifecycleStatus: "INITIATED"
      }
    });
  } else {
    payment = await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: "PENDING",
        trackId,
        providerRef: trackId,
        lifecycleStatus: "INITIATED",
        method: "BENEFIT_GATEWAY",
        provider: "BENEFIT_GATEWAY"
      }
    });
  }

  const amountStr = booking.currencyCode === "BHD"
    ? (Number(booking.totalMinor) / 100).toFixed(3)
    : (Number(booking.totalMinor) / 100).toFixed(2);

  const trandata = encryptTrandata({
    result: "CAPTURED",
    trackid: trackId,
    paymentid: "pid-1",
    tranid: "tid-1",
    ref: "ref-1",
    amt: amountStr,
    udf2: booking.id
  }, TEST_KEY);

  const first = await request(app)
    .post("/api/payments/benefit/response")
    .type("form")
    .send({ trandata });
  assert.equal(first.status, 200);
  assert.match(first.text, /^REDIRECT=/);
  assert.match(first.text, /benefit-gateway\/return/);
  assert.match(first.text, /trackId=/);

  const second = await request(app)
    .post("/api/payments/benefit/response")
    .type("form")
    .send({ trandata });
  assert.equal(second.status, 200);
  assert.match(second.text, /^REDIRECT=/);

  const updated = await prisma.payment.findUnique({ where: { id: payment.id } });
  assert.equal(updated.status, "CONFIRMED");

  const metrics = getPaymentMetricsSnapshot();
  assert.ok(metrics.duplicate_callbacks_total >= 1);

  const statusRes = await request(app)
    .get(`/api/payments/status/${encodeURIComponent(trackId)}`)
    .set("Origin", allowedOrigin)
    .set(memberAuthHeaders(member));
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.body.status, "CONFIRMED");
});

test("resolveFailedCallbackRedirect returns success for already CONFIRMED payment", async () => {
  setBenefitEnv();
  const { resolveFailedCallbackRedirect } = await import(
    "../src/payments/services/benefitCallbackRedirect.js"
  );
  const { extractBenefitCallbackTrackId } = await import(
    "../src/payments/gateways/BenefitGateway.js"
  );

  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  if (!member) {
    assert.ok(true, "skipped: no member");
    return;
  }

  const trackId = `confirmed-catch-${Date.now()}`;
  const payment = await prisma.payment.create({
    data: {
      userId: member.id,
      clubId: member.clubId,
      amount: 16,
      amountMinor: 1600n,
      currency: "BHD",
      currencyCode: "BHD",
      provider: "BENEFIT_GATEWAY",
      method: "BENEFIT_GATEWAY",
      status: "CONFIRMED",
      trackId,
      providerRef: trackId,
      paidAt: new Date(),
      lifecycleStatus: "COMPLETED"
    }
  });

  try {
    const trandata = encryptTrandata({
      result: "CAPTURED",
      trackid: trackId,
      paymentid: "pid-catch",
      amt: "999.000",
      udf2: "not-matching-ref"
    }, TEST_KEY);

    assert.equal(extractBenefitCallbackTrackId({ trandata }), trackId);

    const fallback = await resolveFailedCallbackRedirect({ trandata });
    assert.equal(fallback.outcome, "success");
    assert.equal(fallback.trackId, trackId);
    assert.equal(fallback.payment?.id, payment.id);

    // Simulate catch path response body
    const response = await request(app)
      .post("/api/payments/benefit-gateway/response")
      .type("form")
      .send({ trandata });
    assert.equal(response.status, 200);
    assert.match(response.text, /outcome=success/);
    assert.match(response.text, new RegExp(trackId));
    assert.match(response.text, /paymentId=/);
  } finally {
    await prisma.payment.delete({ where: { id: payment.id } }).catch(() => {});
  }
});

test("benefit response with trandata-only body still includes trackId on CONFIRMED duplicate", async () => {
  setBenefitEnv();

  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  if (!member) {
    assert.ok(true, "skipped: no member");
    return;
  }

  const trackId = `extract-${Date.now()}`;
  const payment = await prisma.payment.create({
    data: {
      userId: member.id,
      clubId: member.clubId,
      amount: 16,
      amountMinor: 1600n,
      currency: "BHD",
      currencyCode: "BHD",
      provider: "BENEFIT_GATEWAY",
      method: "BENEFIT_GATEWAY",
      status: "CONFIRMED",
      trackId,
      providerRef: trackId,
      paidAt: new Date(),
      lifecycleStatus: "COMPLETED"
    }
  });

  try {
    const trandata = encryptTrandata({
      result: "CAPTURED",
      trackid: trackId,
      amt: "16.000"
    }, TEST_KEY);

    const response = await request(app)
      .post("/api/payments/benefit-gateway/response")
      .type("form")
      .send({ trandata });

    assert.equal(response.status, 200);
    assert.match(response.text, /outcome=success/);
    assert.match(response.text, new RegExp(trackId));
  } finally {
    await prisma.payment.delete({ where: { id: payment.id } }).catch(() => {});
  }
});

test("benefit CAPTURED callback still finalizes when post-capture inquiry fails", async () => {
  setBenefitEnv();
  resetPaymentMetricsForTests();

  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  const booking = await prisma.booking.findFirst({
    where: { userId: member?.id, status: "CONFIRMED" },
    orderBy: { createdAt: "desc" }
  });
  if (!member || !booking) {
    assert.ok(true, "skipped: no member booking");
    return;
  }

  const trackId = `inquiry-fail-${Date.now()}`;
  const amountStr = booking.currencyCode === "BHD"
    ? (Number(booking.totalMinor) / 100).toFixed(3)
    : (Number(booking.totalMinor) / 100).toFixed(2);

  let payment = await prisma.payment.findUnique({ where: { bookingId: booking.id } });
  if (!payment) {
    payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        clubId: booking.clubId,
        userId: member.id,
        amount: booking.totalAmount,
        amountMinor: booking.totalMinor,
        currency: booking.currencyCode,
        currencyCode: booking.currencyCode,
        provider: "BENEFIT_GATEWAY",
        providerRef: trackId,
        method: "BENEFIT_GATEWAY",
        status: "PENDING",
        trackId,
        merchantOrderId: booking.id,
        lifecycleStatus: "INITIATED"
      }
    });
  } else {
    payment = await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: "PENDING",
        trackId,
        providerRef: trackId,
        lifecycleStatus: "INITIATED",
        method: "BENEFIT_GATEWAY",
        provider: "BENEFIT_GATEWAY",
        paidAt: null
      }
    });
  }

  await prisma.booking.update({
    where: { id: booking.id },
    data: { paymentStatus: "PENDING" }
  });
  await prisma.invoice.deleteMany({ where: { bookingId: booking.id } });
  await prisma.paymentEvent.deleteMany({ where: { paymentId: payment.id } });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("inquiry")) {
      return {
        ok: true,
        status: 200,
        text: async () => "result=NOT+CAPTURED&trackid=" + trackId
      };
    }
    throw new Error(`unexpected fetch: ${url}`);
  };

  try {
    const trandata = encryptTrandata({
      result: "CAPTURED",
      trackid: trackId,
      paymentid: "pid-inq-fail",
      tranid: "tid-inq-fail",
      ref: "ref-inq-fail",
      amt: amountStr,
      udf2: booking.id
    }, TEST_KEY);

    const response = await request(app)
      .post("/api/payments/benefit-gateway/response")
      .type("form")
      .send({ trandata });

    assert.equal(response.status, 200);
    assert.match(response.text, /outcome=success/);
    assert.doesNotMatch(response.text, /Payment verification failed/);

    const updated = await prisma.payment.findUnique({ where: { id: payment.id } });
    assert.equal(updated.status, "CONFIRMED");
    assert.ok(updated.paidAt, "paidAt must be set after finalize");
    assert.notEqual(updated.lifecycleStatus, "INITIATED");

    const refreshedBooking = await prisma.booking.findUnique({ where: { id: booking.id } });
    assert.equal(refreshedBooking.paymentStatus, "CONFIRMED");

    const events = await prisma.paymentEvent.findMany({
      where: { paymentId: payment.id },
      select: { eventType: true }
    });
    const types = events.map((e) => e.eventType);
    assert.ok(types.includes("CAPTURED"));
    assert.ok(types.includes("VERIFIED"));

    const invoice = await prisma.invoice.findFirst({ where: { bookingId: booking.id } });
    assert.ok(invoice, "invoice must be created");

    const metrics = getPaymentMetricsSnapshot();
    assert.ok(metrics.verification_failures_total >= 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
