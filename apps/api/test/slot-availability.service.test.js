import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db.js";
import {
  assertBookingSlotAllowed,
  assertSlotBlockAllowed
} from "../src/services/slotAvailabilityService.js";
import { buildStartTimeIso } from "../src/services/bookingWindowService.js";
import { allocateBookingId } from "../src/services/bookingReferenceService.js";

const TEST_DATE = "2030-06-18";

test("assertBookingSlotAllowed rejects admin-blocked template segment", async () => {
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

  const blockDate = new Date(Date.UTC(2030, 5, 18));
  await prisma.slotBlock.deleteMany({
    where: { courtId: court.id, slotTemplateId: template.id, blockDate }
  });
  const block = await prisma.slotBlock.create({
    data: {
      courtId: court.id,
      clubId: court.clubId,
      slotTemplateId: template.id,
      blockDate,
      reason: "slot availability test"
    }
  });

  const startTime = new Date(buildStartTimeIso(TEST_DATE, template.startLocalTime));
  const endTime = new Date(startTime.getTime() + 60 * 60000);

  try {
    await assert.rejects(
      () => assertBookingSlotAllowed({ courtId: court.id, startTime, endTime }),
      (error) => {
        assert.equal(error.statusCode, 409);
        assert.equal(error.code, "SLOT_BLOCKED");
        return true;
      }
    );
  } finally {
    await prisma.slotBlock.delete({ where: { id: block.id } }).catch(() => undefined);
  }
});

test("assertBookingSlotAllowed passes for unblocked template with no booking overlap", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  if (!court) {
    assert.ok(true, "skipped: no active court");
    return;
  }

  const dayOfWeek = new Date(Date.UTC(2030, 5, 19)).getUTCDay();
  const dateStr = "2030-06-19";
  const template = await prisma.courtSlotTemplate.findFirst({
    where: { courtId: court.id, dayOfWeek, isActive: true, isBlockedDefault: false }
  });
  if (!template) {
    assert.ok(true, "skipped: no slot template for test weekday");
    return;
  }

  const startTime = new Date(buildStartTimeIso(dateStr, template.startLocalTime));
  const endTime = new Date(startTime.getTime() + 60 * 60000);

  await assert.doesNotReject(() => assertBookingSlotAllowed({
    courtId: court.id,
    startTime,
    endTime
  }));
});

test("assertSlotBlockAllowed rejects when template segment has a booking", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const user = await prisma.user.findFirst();
  if (!court || !user) {
    assert.ok(true, "skipped: no court or user");
    return;
  }

  const dateStr = "2030-07-10";
  const dayOfWeek = new Date(Date.UTC(2030, 6, 10)).getUTCDay();
  const template = await prisma.courtSlotTemplate.findFirst({
    where: { courtId: court.id, dayOfWeek, isActive: true }
  });
  if (!template) {
    assert.ok(true, "skipped: no template");
    return;
  }

  const startTime = new Date(buildStartTimeIso(dateStr, template.startLocalTime));
  const endTime = new Date(startTime.getTime() + 60 * 60000);
  const bookingId = await prisma.$transaction((tx) => allocateBookingId(tx, startTime));

  const booking = await prisma.booking.create({
    data: {
      id: bookingId,
      clubId: court.clubId,
      courtId: court.id,
      userId: user.id,
      startTime,
      endTime,
      bookingDate: new Date(Date.UTC(2030, 6, 10)),
      durationMinutes: 60,
      totalAmount: 0,
      subtotalMinor: 0n,
      discountMinor: 0n,
      totalMinor: 0n,
      currencyCode: "USD",
      status: "CONFIRMED",
      paymentStatus: "CONFIRMED"
    }
  });

  try {
    await assert.rejects(
      () => assertSlotBlockAllowed({
        courtId: court.id,
        blockDate: dateStr,
        slotTemplateId: template.id
      }),
      (error) => {
        assert.equal(error.statusCode, 409);
        assert.equal(error.code, "SLOT_HAS_BOOKING");
        return true;
      }
    );
  } finally {
    await prisma.booking.delete({ where: { id: booking.id } }).catch(() => undefined);
  }
});
