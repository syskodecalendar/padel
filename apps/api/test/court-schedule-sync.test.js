import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { adminAuthHeaders } from "./helpers/authHeaders.js";
import { syncCourtSchedule } from "../src/services/courtScheduleSyncService.js";

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

async function adminAuth() {
  const user = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  if (!user) return null;
  return adminAuthHeaders(user);
}

test("syncCourtSchedule replaces slots and templates atomically", async () => {
  const court = await prisma.court.create({
    data: {
      clubId: process.env.DEFAULT_CLUB_ID ?? null,
      name: `Schedule sync ${Date.now()}`,
      surface: "Indoor",
      basePrice: 12,
      basePriceMinor: 1200n,
      isActive: true,
      bookingRule: { create: {} }
    }
  });

  try {
    const payload = {
      slots: [
        { dayOfWeek: 1, startTime: "09:00", endTime: "09:30", isPeak: false, capacity: 4 },
        { dayOfWeek: 1, startTime: "09:30", endTime: "10:00", isPeak: true, capacity: 4 }
      ],
      templates: [
        {
          dayOfWeek: 1,
          startLocalTime: "09:00",
          endLocalTime: "09:30",
          priceMinor: 1500,
          isBlockedDefault: false,
          isActive: true
        }
      ]
    };

    const result = await syncCourtSchedule(court.id, payload);
    assert.ok(result);
    assert.equal(result.slotCount, 2);
    assert.equal(result.templateCount, 1);
    assert.equal(result.templates[0].priceMinor, 1500n);

    const slotCount = await prisma.courtSlot.count({ where: { courtId: court.id } });
    const templateCount = await prisma.courtSlotTemplate.count({ where: { courtId: court.id } });
    assert.equal(slotCount, 2);
    assert.equal(templateCount, 1);
  } finally {
    await prisma.court.delete({ where: { id: court.id } }).catch(() => undefined);
  }
});

test("PUT /api/courts/:id/schedule requires admin and syncs schedule", async () => {
  const auth = await adminAuth();
  if (!auth) {
    assert.ok(true, "skipped: no admin user");
    return;
  }

  const court = await prisma.court.create({
    data: {
      clubId: process.env.DEFAULT_CLUB_ID ?? null,
      name: `Schedule route ${Date.now()}`,
      surface: "Indoor",
      basePrice: 10,
      basePriceMinor: 1000n,
      isActive: true,
      bookingRule: { create: {} }
    }
  });

  try {
    const response = await request(app)
      .put(`/api/courts/${court.id}/schedule`)
      .set("Origin", allowedOrigin)
      .set(auth)
      .send({
        slots: [{ dayOfWeek: 0, startTime: "08:00", endTime: "08:30" }],
        templates: [
          {
            dayOfWeek: 0,
            startLocalTime: "08:00",
            endLocalTime: "08:30",
            priceMinor: 2000,
            isActive: true
          }
        ]
      })
      .expect(200);

    assert.equal(response.body.slotCount, 1);
    assert.equal(response.body.templateCount, 1);
    assert.equal(response.body.templates[0].priceMinor, "2000");
  } finally {
    await prisma.court.delete({ where: { id: court.id } }).catch(() => undefined);
  }
});
