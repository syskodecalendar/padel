import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { adminAuthHeaders } from "./helpers/authHeaders.js";
import { buildStartTimeIso } from "../src/services/bookingWindowService.js";

const TEST_DATE = "2030-06-18";
const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

test("POST /api/bookings on admin-blocked slot returns 409 SLOT_BLOCKED", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  if (!court) {
    assert.ok(true, "skipped: no active court");
    return;
  }

  const dayOfWeek = new Date(Date.UTC(2030, 5, 18)).getUTCDay();
  const template = await prisma.courtSlotTemplate.findFirst({
    where: { courtId: court.id, dayOfWeek, isActive: true }
  });
  if (!template) {
    assert.ok(true, "skipped: no slot template for test weekday");
    return;
  }

  const user = await prisma.user.findFirst({
    where: { role: "CLUB_ADMIN" }
  });
  if (!user) {
    assert.ok(true, "skipped: no user");
    return;
  }

  const blockDate = new Date(Date.UTC(2030, 5, 18));
  await prisma.slotBlock.deleteMany({
    where: {
      courtId: court.id,
      slotTemplateId: template.id,
      blockDate
    }
  });
  const block = await prisma.slotBlock.create({
    data: {
      courtId: court.id,
      clubId: court.clubId,
      slotTemplateId: template.id,
      blockDate,
      reason: "integration block test"
    }
  });

  const startTime = buildStartTimeIso(TEST_DATE, template.startLocalTime);

  try {
    const response = await request(app)
      .post("/api/bookings")
      .set("Origin", allowedOrigin)
      .set(adminAuthHeaders(user))
      .send({
        courtId: court.id,
        startTime,
        durationMinutes: 60,
        playerName: user.fullName ?? "Test Player",
        playerEmail: user.email,
        guestVerified: true
      });

    assert.equal(
      response.status,
      409,
      `expected 409, got ${response.status}: ${JSON.stringify(response.body)}`
    );
    assert.equal(response.body.code, "SLOT_BLOCKED");
  } finally {
    await prisma.slotBlock.delete({ where: { id: block.id } }).catch(() => undefined);
  }
});
