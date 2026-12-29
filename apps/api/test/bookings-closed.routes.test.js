import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { adminAuthHeaders, memberAuthHeaders } from "./helpers/authHeaders.js";
import { buildStartTimeIso } from "../src/services/bookingWindowService.js";

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

async function findBookableSlot(court) {
  const future = new Date();
  future.setUTCDate(future.getUTCDate() + 14);
  const dateStr = future.toISOString().slice(0, 10);
  const dayOfWeek = future.getUTCDay();
  const template = await prisma.courtSlotTemplate.findFirst({
    where: { courtId: court.id, dayOfWeek, isActive: true }
  });
  if (!template) return null;
  return {
    startTime: buildStartTimeIso(dateStr, template.startLocalTime)
  };
}

test("GET /api/settings/public includes bookingsOpen", async () => {
  const response = await request(app).get("/api/settings/public").expect(200);
  assert.equal(typeof response.body.bookingsOpen, "boolean");
  assert.equal(typeof response.body.paymentOptions?.CASH_ON_ARRIVAL, "boolean");
});

test("POST /api/bookings returns 403 BOOKINGS_CLOSED for members when bookings are closed", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  if (!court || !member) {
    assert.ok(true, "skipped: missing court or member");
    return;
  }

  const slot = await findBookableSlot(court);
  if (!slot) {
    assert.ok(true, "skipped: no slot template");
    return;
  }

  const settings = await prisma.clubSettings.findUnique({ where: { clubId: court.clubId } });
  const previousMetadata = settings?.metadata ?? {};
  const restoreMetadata = { ...previousMetadata };

  await prisma.clubSettings.upsert({
    where: { clubId: court.clubId },
    create: {
      clubId: court.clubId,
      metadata: { ...previousMetadata, bookingsOpen: false }
    },
    update: {
      metadata: { ...previousMetadata, bookingsOpen: false }
    }
  });

  try {
    const response = await request(app)
      .post("/api/bookings")
      .set("Origin", allowedOrigin)
      .set(memberAuthHeaders(member))
      .send({
        courtId: court.id,
        startTime: slot.startTime,
        durationMinutes: 60,
        playerName: member.fullName ?? "Test Member",
        playerEmail: member.email,
        paymentMethod: "CASH_ON_ARRIVAL"
      });

    assert.equal(response.status, 403);
    assert.equal(response.body.code, "BOOKINGS_CLOSED");
  } finally {
    if (settings) {
      await prisma.clubSettings.update({
        where: { clubId: court.clubId },
        data: { metadata: restoreMetadata }
      });
    } else {
      await prisma.clubSettings.delete({ where: { clubId: court.clubId } }).catch(() => undefined);
    }
  }
});

test("POST /api/bookings allowed for CLUB_ADMIN when bookings are closed", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const admin = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  if (!court || !admin) {
    assert.ok(true, "skipped: missing court or admin");
    return;
  }

  const slot = await findBookableSlot(court);
  if (!slot) {
    assert.ok(true, "skipped: no slot template");
    return;
  }

  const settings = await prisma.clubSettings.findUnique({ where: { clubId: court.clubId } });
  const previousMetadata = settings?.metadata ?? {};

  await prisma.clubSettings.upsert({
    where: { clubId: court.clubId },
    create: {
      clubId: court.clubId,
      metadata: { ...previousMetadata, bookingsOpen: false }
    },
    update: {
      metadata: { ...previousMetadata, bookingsOpen: false }
    }
  });

  try {
    const response = await request(app)
      .post("/api/bookings")
      .set("Origin", allowedOrigin)
      .set(adminAuthHeaders(admin))
      .send({
        courtId: court.id,
        startTime: slot.startTime,
        durationMinutes: 60,
        playerName: admin.fullName ?? "Admin",
        playerEmail: admin.email,
        paymentMethod: "CASH_ON_ARRIVAL"
      });

    assert.notEqual(response.status, 403, JSON.stringify(response.body));
    assert.notEqual(response.body.code, "BOOKINGS_CLOSED");
  } finally {
    await prisma.clubSettings.upsert({
      where: { clubId: court.clubId },
      create: {
        clubId: court.clubId,
        metadata: previousMetadata
      },
      update: {
        metadata: previousMetadata
      }
    });
  }
});
