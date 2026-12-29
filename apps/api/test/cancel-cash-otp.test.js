import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import bcrypt from "bcryptjs";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { adminAuthHeaders, memberAuthHeaders } from "./helpers/authHeaders.js";
import { buildStartTimeIso } from "../src/services/bookingWindowService.js";

const TEST_DATE = "2030-07-10";
const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

async function findBookableSlot(courtId) {
  const dayOfWeek = new Date(Date.UTC(2030, 6, 10)).getUTCDay();
  const template = await prisma.courtSlotTemplate.findFirst({
    where: { courtId, dayOfWeek, isActive: true }
  });
  if (!template) return null;
  const startTime = buildStartTimeIso(TEST_DATE, template.startLocalTime);
  return { startTime, durationMinutes: 60 };
}

test("member POST /bookings/:id/cancel returns 403 SELF_CANCEL_DISABLED", async () => {
  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  const booking = await prisma.booking.findFirst({
    where: { userId: member?.id, status: "CONFIRMED" },
    orderBy: { createdAt: "desc" }
  });
  if (!member || !booking) {
    assert.ok(true, "skipped: no member booking");
    return;
  }

  const response = await request(app)
    .post(`/api/bookings/${booking.id}/cancel`)
    .set("Origin", allowedOrigin)
    .set(memberAuthHeaders(member))
    .send({ reason: "Member cancel attempt" });

  assert.equal(response.status, 403);
  assert.equal(response.body.code, "SELF_CANCEL_DISABLED");
});

test("admin cancel without reason returns 400", async () => {
  const admin = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  const booking = await prisma.booking.findFirst({
    where: { status: "CONFIRMED" },
    orderBy: { createdAt: "desc" }
  });
  if (!admin || !booking) {
    assert.ok(true, "skipped: no admin or booking");
    return;
  }

  const response = await request(app)
    .post(`/api/bookings/${booking.id}/cancel`)
    .set("Origin", allowedOrigin)
    .set(adminAuthHeaders(admin))
    .send({});

  assert.equal(response.status, 400);
});

test("POST /bookings CASH_ON_ARRIVAL sets paymentStatus PENDING and booking CONFIRMED", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const admin = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  if (!court || !admin) {
    assert.ok(true, "skipped: no court or admin");
    return;
  }

  const slot = await findBookableSlot(court.id);
  if (!slot) {
    assert.ok(true, "skipped: no slot template");
    return;
  }

  const response = await request(app)
    .post("/api/bookings")
    .set("Origin", allowedOrigin)
    .set(adminAuthHeaders(admin))
    .set("x-idempotency-key", `test-cash-${Date.now()}`)
    .send({
      courtId: court.id,
      startTime: slot.startTime,
      durationMinutes: slot.durationMinutes,
      playerName: admin.fullName ?? "Cash Test",
      playerEmail: admin.email,
      guestVerified: true,
      paymentMethod: "CASH_ON_ARRIVAL"
    });

  assert.equal(response.status, 201, JSON.stringify(response.body));
  assert.equal(response.body.paymentStatus, "PENDING");
  assert.equal(response.body.status, "CONFIRMED");

  if (response.body.id) {
    await prisma.booking.delete({ where: { id: response.body.id } }).catch(() => undefined);
  }
});

test("PATCH payment PENDING to CONFIRMED with optional reason", async () => {
  const pendingPayment = await prisma.payment.findFirst({
    where: { status: "PENDING" },
    orderBy: { createdAt: "desc" }
  });
  const admin = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  if (!pendingPayment || !admin) {
    assert.ok(true, "skipped: no pending payment");
    return;
  }

  const response = await request(app)
    .patch(`/api/payments/${pendingPayment.id}/status`)
    .set("Origin", allowedOrigin)
    .set(adminAuthHeaders(admin))
    .send({ status: "CONFIRMED", reason: "Paid at desk (test)" });

  assert.equal(response.status, 200);
  assert.equal(response.body.status, "CONFIRMED");
});

test("register verify with seeded OTP creates user", async () => {
  const email = `otp-test-${Date.now()}@example.test`;
  const code = "654321";
  const codeHash = await bcrypt.hash(code, 10);
  await prisma.authOtp.create({
    data: {
      email,
      purpose: "REGISTER",
      codeHash,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      payload: { fullName: "OTP Test User" }
    }
  });

  const response = await request(app)
    .post("/api/auth/register/verify")
    .set("Origin", allowedOrigin)
    .send({
      email,
      code,
      password: "TestPass123!",
      fullName: "OTP Test User"
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.code, "AUTHENTICATED");
  assert.equal(response.body.user.email, email);

  await prisma.user.deleteMany({ where: { email } }).catch(() => undefined);
  await prisma.authOtp.deleteMany({ where: { email } }).catch(() => undefined);
});
