import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { adminAuthHeaders } from "./helpers/authHeaders.js";
import { buildStartTimeIso } from "../src/services/bookingWindowService.js";

const TEST_DATE = "2031-07-15";
const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

async function findBookableSlot(courtId) {
  const dayOfWeek = new Date(Date.UTC(2031, 6, 15)).getUTCDay();
  return prisma.courtSlotTemplate.findFirst({
    where: { courtId, dayOfWeek, isActive: true, isBlockedDefault: false }
  });
}

test("POST /api/bookings rejects privacy curtains when court does not offer them", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  if (!court) {
    assert.ok(true, "skipped: no active court");
    return;
  }

  const template = await findBookableSlot(court.id);
  if (!template) {
    assert.ok(true, "skipped: no slot template for test weekday");
    return;
  }

  const user = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  if (!user) {
    assert.ok(true, "skipped: no admin user");
    return;
  }

  const previous = Boolean(court.privacyCurtainsAvailable);
  await prisma.court.update({
    where: { id: court.id },
    data: { privacyCurtainsAvailable: false }
  });

  try {
    const response = await request(app)
      .post("/api/bookings")
      .set("Origin", allowedOrigin)
      .set(adminAuthHeaders(user))
      .send({
        courtId: court.id,
        startTime: buildStartTimeIso(TEST_DATE, template.startLocalTime),
        durationMinutes: 60,
        playerName: user.fullName ?? "Test Player",
        playerEmail: user.email,
        guestVerified: true,
        paymentMethod: "CASH_ON_ARRIVAL",
        privacyCurtainsRequested: true
      });

    assert.equal(
      response.status,
      400,
      `expected 400, got ${response.status}: ${JSON.stringify(response.body)}`
    );
    assert.equal(response.body.code, "PRIVACY_CURTAINS_UNAVAILABLE");
  } finally {
    await prisma.court.update({
      where: { id: court.id },
      data: { privacyCurtainsAvailable: previous }
    });
  }
});

test("POST /api/bookings persists privacyCurtainsRequested when court offers them", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  if (!court) {
    assert.ok(true, "skipped: no active court");
    return;
  }

  const template = await findBookableSlot(court.id);
  if (!template) {
    assert.ok(true, "skipped: no slot template for test weekday");
    return;
  }

  const user = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  if (!user) {
    assert.ok(true, "skipped: no admin user");
    return;
  }

  const previous = Boolean(court.privacyCurtainsAvailable);
  await prisma.court.update({
    where: { id: court.id },
    data: { privacyCurtainsAvailable: true }
  });

  let createdId = null;
  try {
    const response = await request(app)
      .post("/api/bookings")
      .set("Origin", allowedOrigin)
      .set(adminAuthHeaders(user))
      .send({
        courtId: court.id,
        startTime: buildStartTimeIso(TEST_DATE, template.startLocalTime),
        durationMinutes: 60,
        playerName: user.fullName ?? "Test Player",
        playerEmail: user.email,
        guestVerified: true,
        paymentMethod: "CASH_ON_ARRIVAL",
        privacyCurtainsRequested: true
      });

    assert.ok(
      response.status === 201 || response.status === 200,
      `expected success, got ${response.status}: ${JSON.stringify(response.body)}`
    );
    createdId = response.body.id;
    if (createdId) {
      assert.equal(response.body.privacyCurtainsRequested, true);
      const row = await prisma.booking.findUnique({ where: { id: createdId } });
      assert.equal(row?.privacyCurtainsRequested, true);
    }
  } finally {
    if (createdId) {
      await prisma.bookingAddon.deleteMany({ where: { bookingId: createdId } }).catch(() => undefined);
      await prisma.payment.deleteMany({ where: { bookingId: createdId } }).catch(() => undefined);
      await prisma.bookingStatusEvent.deleteMany({ where: { bookingId: createdId } }).catch(() => undefined);
      await prisma.booking.delete({ where: { id: createdId } }).catch(() => undefined);
    }
    await prisma.court.update({
      where: { id: court.id },
      data: { privacyCurtainsAvailable: previous }
    });
  }
});
