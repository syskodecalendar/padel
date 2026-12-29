import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { adminAuthHeaders, memberAuthHeaders } from "./helpers/authHeaders.js";
import { buildStartTimeIso } from "../src/services/bookingWindowService.js";

const TEST_DATE = "2030-08-12";
const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

async function findBookableSlot(courtId, date = TEST_DATE) {
  const [y, m, d] = date.split("-").map(Number);
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const template = await prisma.courtSlotTemplate.findFirst({
    where: { courtId, dayOfWeek, isActive: true }
  });
  if (!template) return null;
  const startTime = buildStartTimeIso(date, template.startLocalTime);
  return { startTime, durationMinutes: 60 };
}

async function cleanupBooking(bookingId) {
  if (!bookingId) return;
  await prisma.booking.delete({ where: { id: bookingId } }).catch(() => undefined);
}

test("admin books existing member with CASH_ON_ARRIVAL → CONFIRMED booking, PENDING payment", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const admin = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  if (!court || !admin || !member) {
    assert.ok(true, "skipped: missing court/admin/member");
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
    .set("x-idempotency-key", `admin-cash-member-${Date.now()}`)
    .send({
      courtId: court.id,
      startTime: slot.startTime,
      durationMinutes: slot.durationMinutes,
      memberId: member.id,
      paymentMethod: "CASH_ON_ARRIVAL",
      guestVerified: true
    });

  assert.equal(response.status, 201, JSON.stringify(response.body));
  assert.equal(response.body.userId, member.id);
  assert.equal(response.body.status, "CONFIRMED");
  assert.equal(response.body.paymentStatus, "PENDING");
  assert.equal(response.body.payment?.method, "CASH_ON_ARRIVAL");
  assert.equal(response.body.payment?.status, "PENDING");
  assert.ok(Number(response.body.totalAmount) > 0 || Number(response.body.totalMinor) > 0);

  await cleanupBooking(response.body.id);
});

test("admin books member with adminDiscountPercent 50 → discounted totals", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const admin = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  if (!court || !admin || !member) {
    assert.ok(true, "skipped: missing court/admin/member");
    return;
  }

  const slot = await findBookableSlot(court.id, "2030-08-13");
  if (!slot) {
    assert.ok(true, "skipped: no slot template");
    return;
  }

  const quoteRes = await request(app)
    .post("/api/bookings/quote")
    .set("Origin", allowedOrigin)
    .set(adminAuthHeaders(admin))
    .send({
      courtId: court.id,
      startTime: slot.startTime,
      durationMinutes: slot.durationMinutes,
      adminDiscountPercent: 50
    });
  assert.equal(quoteRes.status, 200, JSON.stringify(quoteRes.body));
  const subtotal = BigInt(quoteRes.body.subtotalMinor);
  const discount = BigInt(quoteRes.body.discountMinor);
  assert.equal(discount, subtotal / 2n);
  assert.equal(quoteRes.body.appliedAdminDiscountPercent, 50);
  assert.equal(quoteRes.body.appliedOffer, null);

  const response = await request(app)
    .post("/api/bookings")
    .set("Origin", allowedOrigin)
    .set(adminAuthHeaders(admin))
    .set("x-idempotency-key", `admin-discount-50-${Date.now()}`)
    .send({
      courtId: court.id,
      startTime: slot.startTime,
      durationMinutes: slot.durationMinutes,
      memberId: member.id,
      paymentMethod: "CASH_ON_ARRIVAL",
      adminDiscountPercent: 50,
      guestVerified: true
    });

  assert.equal(response.status, 201, JSON.stringify(response.body));
  assert.equal(response.body.paymentStatus, "PENDING");
  assert.equal(String(response.body.discountMinor), String(discount));
  assert.equal(response.body.offerId, null);

  await cleanupBooking(response.body.id);
});

test("admin books member with adminDiscountPercent 100 → zero total, payment CONFIRMED", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const admin = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  if (!court || !admin || !member) {
    assert.ok(true, "skipped: missing court/admin/member");
    return;
  }

  const slot = await findBookableSlot(court.id, "2030-08-14");
  if (!slot) {
    assert.ok(true, "skipped: no slot template");
    return;
  }

  const response = await request(app)
    .post("/api/bookings")
    .set("Origin", allowedOrigin)
    .set(adminAuthHeaders(admin))
    .set("x-idempotency-key", `admin-discount-100-${Date.now()}`)
    .send({
      courtId: court.id,
      startTime: slot.startTime,
      durationMinutes: slot.durationMinutes,
      memberId: member.id,
      paymentMethod: "CASH_ON_ARRIVAL",
      adminDiscountPercent: 100,
      guestVerified: true
    });

  assert.equal(response.status, 201, JSON.stringify(response.body));
  assert.equal(Number(response.body.totalAmount), 0);
  assert.equal(String(response.body.totalMinor), "0");
  assert.equal(response.body.paymentStatus, "CONFIRMED");
  assert.equal(response.body.payment?.status, "CONFIRMED");
  assert.equal(response.body.payment?.method, "CASH_ON_ARRIVAL");

  await cleanupBooking(response.body.id);
});

test("member cannot pass adminDiscountPercent on create or quote", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  if (!court || !member) {
    assert.ok(true, "skipped: missing court/member");
    return;
  }

  const slot = await findBookableSlot(court.id, "2030-08-15");
  if (!slot) {
    assert.ok(true, "skipped: no slot template");
    return;
  }

  const quoteRes = await request(app)
    .post("/api/bookings/quote")
    .set("Origin", allowedOrigin)
    .set(memberAuthHeaders(member))
    .send({
      courtId: court.id,
      startTime: slot.startTime,
      durationMinutes: slot.durationMinutes,
      adminDiscountPercent: 50
    });
  assert.equal(quoteRes.status, 403);
  assert.equal(quoteRes.body.code, "ADMIN_DISCOUNT_FORBIDDEN");

  const createRes = await request(app)
    .post("/api/bookings")
    .set("Origin", allowedOrigin)
    .set(memberAuthHeaders(member))
    .set("x-idempotency-key", `member-discount-forbid-${Date.now()}`)
    .send({
      courtId: court.id,
      startTime: slot.startTime,
      durationMinutes: slot.durationMinutes,
      playerName: member.fullName ?? "Member",
      playerEmail: member.email,
      paymentMethod: "CASH_ON_ARRIVAL",
      adminDiscountPercent: 50,
      guestVerified: true
    });
  assert.equal(createRes.status, 403);
  assert.equal(createRes.body.code, "ADMIN_DISCOUNT_FORBIDDEN");
});
