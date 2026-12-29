import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db.js";
import { deleteCourtById } from "../src/services/courtDeleteService.js";
import { buildStartTimeIso } from "../src/services/bookingWindowService.js";
import { allocateBookingId } from "../src/services/bookingReferenceService.js";

test("deleteCourtById soft-disables court with future confirmed booking", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const user = await prisma.user.findFirst();
  if (!court || !user) {
    assert.ok(true, "skipped: no court or user");
    return;
  }

  const futureStart = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const futureEnd = new Date(futureStart.getTime() + 60 * 60000);
  const bookingId = await prisma.$transaction((tx) => allocateBookingId(tx, futureStart));

  const booking = await prisma.booking.create({
    data: {
      id: bookingId,
      clubId: court.clubId,
      courtId: court.id,
      userId: user.id,
      startTime: futureStart,
      endTime: futureEnd,
      bookingDate: futureStart,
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
    const result = await deleteCourtById(court.id);
    assert.equal(result.mode, "soft");
    assert.equal(result.code, "COURT_SOFT_DISABLED");
    const updated = await prisma.court.findUnique({ where: { id: court.id } });
    assert.equal(updated?.isActive, false);
  } finally {
    await prisma.booking.delete({ where: { id: booking.id } }).catch(() => undefined);
    await prisma.court.update({
      where: { id: court.id },
      data: { isActive: true }
    }).catch(() => undefined);
  }
});

test("deleteCourtById hard-deletes inactive court with only past bookings", async () => {
  const court = await prisma.court.create({
    data: {
      clubId: process.env.DEFAULT_CLUB_ID ?? null,
      name: `Test delete court ${Date.now()}`,
      surface: "Indoor",
      basePrice: 10,
      basePriceMinor: 1000n,
      isActive: false,
      bookingRule: { create: {} }
    }
  });
  const user = await prisma.user.findFirst();
  if (!user) {
    await prisma.court.delete({ where: { id: court.id } }).catch(() => undefined);
    assert.ok(true, "skipped: no user");
    return;
  }

  const dateStr = "2020-06-15";
  const startTime = new Date(buildStartTimeIso(dateStr, "09:00"));
  const endTime = new Date(startTime.getTime() + 60 * 60000);
  const bookingId = await prisma.$transaction((tx) => allocateBookingId(tx, startTime));

  await prisma.booking.create({
    data: {
      id: bookingId,
      clubId: court.clubId,
      courtId: court.id,
      userId: user.id,
      startTime,
      endTime,
      bookingDate: startTime,
      durationMinutes: 60,
      totalAmount: 0,
      subtotalMinor: 0n,
      discountMinor: 0n,
      totalMinor: 0n,
      currencyCode: "USD",
      status: "COMPLETED",
      paymentStatus: "CONFIRMED"
    }
  });

  const result = await deleteCourtById(court.id);
  assert.equal(result.mode, "hard");
  assert.equal(result.code, "COURT_DELETED");

  const gone = await prisma.court.findUnique({ where: { id: court.id } });
  assert.equal(gone, null);
});
