import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db.js";
import { allocateBookingId } from "../src/services/bookingReferenceService.js";
import { persistBookingAddons, clearBookingAddons } from "../src/services/bookingPricingService.js";
import { clubWallClockInstant } from "../src/services/bookingWindowService.js";
import { resolveClubTimezone } from "../src/services/report/timezoneReport.js";
import {
  equipmentAvailableFromInUse,
  equipmentHasCommittedAddons,
  quantityCommittedByEquipment,
  quantityInUseNowByEquipment,
  serializeEquipmentRow
} from "../src/services/equipmentService.js";

async function cleanupBooking(bookingId) {
  await prisma.$transaction(async (tx) => {
    await clearBookingAddons(tx, bookingId);
  }).catch(() => undefined);
  await prisma.booking.delete({ where: { id: bookingId } }).catch(() => undefined);
}

test("serializeEquipmentRow uses quantityInUseNow for available", () => {
  const row = serializeEquipmentRow(
    { id: "eq-1", quantityTotal: 10, quantityReserved: 99, sessionRateMinor: 0n },
    null,
    3
  );
  assert.equal(row.quantityInUseNow, 3);
  assert.equal(row.quantityReserved, 3);
  assert.equal(row.available, 7);
});

test("equipmentAvailableFromInUse never goes negative", () => {
  assert.equal(equipmentAvailableFromInUse(5, 8), 0);
});

test("quantityInUseNow counts only ongoing CONFIRMED bookings", async () => {
  const equipment = await prisma.equipment.findFirst({ where: { status: "ACTIVE", quantityTotal: { gte: 5 } } });
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const user = await prisma.user.findFirst();
  if (!equipment || !court || !user) {
    assert.ok(true, "skipped: missing seed data");
    return;
  }

  const now = new Date();
  const timezone = await resolveClubTimezone(court.clubId);
  const clubNow = clubWallClockInstant(now, timezone);
  const ongoingStart = new Date(clubNow.getTime() - 30 * 60 * 1000);
  const ongoingEnd = new Date(clubNow.getTime() + 30 * 60 * 1000);
  const futureStart = new Date(clubNow.getTime() + 2 * 60 * 60 * 1000);
  const futureEnd = new Date(futureStart.getTime() + 60 * 60 * 1000);
  const endedStart = new Date(clubNow.getTime() - 3 * 60 * 60 * 1000);
  const endedEnd = new Date(clubNow.getTime() - 2 * 60 * 60 * 1000);

  const ongoingId = await prisma.$transaction((tx) => allocateBookingId(tx, ongoingStart));
  const futureId = await prisma.$transaction((tx) => allocateBookingId(tx, futureStart));
  const endedId = await prisma.$transaction((tx) => allocateBookingId(tx, endedStart));
  await prisma.bookingAddon.deleteMany({ where: { bookingId: { in: [ongoingId, futureId, endedId] } } });
  await prisma.booking.deleteMany({ where: { id: { in: [ongoingId, futureId, endedId] } } });

  try {
    await prisma.booking.createMany({
      data: [
        {
          id: ongoingId,
          clubId: court.clubId,
          courtId: court.id,
          userId: user.id,
          startTime: ongoingStart,
          endTime: ongoingEnd,
          durationMinutes: 60,
          status: "CONFIRMED",
          totalAmount: 0,
          totalMinor: 0n
        },
        {
          id: futureId,
          clubId: court.clubId,
          courtId: court.id,
          userId: user.id,
          startTime: futureStart,
          endTime: futureEnd,
          durationMinutes: 60,
          status: "CONFIRMED",
          totalAmount: 0,
          totalMinor: 0n
        },
        {
          id: endedId,
          clubId: court.clubId,
          courtId: court.id,
          userId: user.id,
          startTime: endedStart,
          endTime: endedEnd,
          durationMinutes: 60,
          status: "COMPLETED",
          totalAmount: 0,
          totalMinor: 0n
        }
      ]
    });

    await prisma.$transaction((tx) =>
      persistBookingAddons(tx, ongoingId, [{ equipmentId: equipment.id, quantity: 2 }], 60, {
        startTime: ongoingStart,
        endTime: ongoingEnd
      })
    );
    await prisma.$transaction((tx) =>
      persistBookingAddons(tx, futureId, [{ equipmentId: equipment.id, quantity: 3 }], 60, {
        startTime: futureStart,
        endTime: futureEnd
      })
    );
    await prisma.$transaction((tx) =>
      persistBookingAddons(tx, endedId, [{ equipmentId: equipment.id, quantity: 4 }], 60, {
        startTime: endedStart,
        endTime: endedEnd
      })
    );

    const inUseMap = await quantityInUseNowByEquipment([equipment.id], now, { timezone });
    assert.equal(inUseMap.get(equipment.id), 2);

    const committedMap = await quantityCommittedByEquipment([equipment.id], now);
    assert.equal(committedMap.get(equipment.id), 5);

    const hasCommitted = await equipmentHasCommittedAddons(equipment.id, now);
    assert.equal(hasCommitted, true);

    const equipmentRow = await prisma.equipment.findUnique({ where: { id: equipment.id } });
    assert.equal(equipmentRow?.quantityReserved, 0);
  } finally {
    await cleanupBooking(ongoingId);
    await cleanupBooking(futureId);
    await cleanupBooking(endedId);
  }
});

test("ended booking addons do not count as in use without cron", async () => {
  const equipment = await prisma.equipment.findFirst({ where: { status: "ACTIVE", quantityTotal: { gte: 2 } } });
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const user = await prisma.user.findFirst();
  if (!equipment || !court || !user) {
    assert.ok(true, "skipped: missing seed data");
    return;
  }

  const now = new Date();
  const startTime = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const endTime = new Date(now.getTime() - 60 * 60 * 1000);
  const bookingId = await prisma.$transaction((tx) => allocateBookingId(tx, startTime));

  try {
    await prisma.booking.create({
      data: {
        id: bookingId,
        clubId: court.clubId,
        courtId: court.id,
        userId: user.id,
        startTime,
        endTime,
        durationMinutes: 60,
        status: "COMPLETED",
        totalAmount: 0,
        totalMinor: 0n
      }
    });

    await prisma.$transaction((tx) =>
      persistBookingAddons(tx, bookingId, [{ equipmentId: equipment.id, quantity: 1 }], 60, {
        startTime,
        endTime
      })
    );

    const inUseMap = await quantityInUseNowByEquipment([equipment.id], now);
    assert.equal(inUseMap.get(equipment.id) ?? 0, 0);
  } finally {
    await cleanupBooking(bookingId);
  }
});

test("SALE addons decrement quantityTotal and restore on clear", async () => {
  const equipment = await prisma.equipment.findFirst({ where: { status: "ACTIVE", quantityTotal: { gte: 8 } } });
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const user = await prisma.user.findFirst();
  if (!equipment || !court || !user) {
    assert.ok(true, "skipped: missing seed data");
    return;
  }

  const originalTotal = equipment.quantityTotal;
  const originalSale = {
    saleEnabled: equipment.saleEnabled,
    salePackSize: equipment.salePackSize,
    salePackPriceMinor: equipment.salePackPriceMinor
  };
  await prisma.equipment.update({
    where: { id: equipment.id },
    data: { saleEnabled: true, salePackSize: 4, salePackPriceMinor: 900n }
  });

  const startTime = new Date("2031-08-01T10:00:00.000Z");
  const endTime = new Date(startTime.getTime() + 60 * 60 * 1000);
  const bookingId = await prisma.$transaction((tx) => allocateBookingId(tx, startTime));

  try {
    await prisma.booking.create({
      data: {
        id: bookingId,
        clubId: court.clubId,
        courtId: court.id,
        userId: user.id,
        startTime,
        endTime,
        durationMinutes: 60,
        status: "CONFIRMED",
        totalAmount: 0,
        totalMinor: 0n
      }
    });

    await prisma.$transaction((tx) =>
      persistBookingAddons(
        tx,
        bookingId,
        [{ equipmentId: equipment.id, quantity: 1, fulfillmentType: "SALE" }],
        60,
        { startTime, endTime }
      )
    );

    const afterSale = await prisma.equipment.findUnique({ where: { id: equipment.id } });
    assert.equal(afterSale?.quantityTotal, originalTotal - 4);

    const inUseMap = await quantityInUseNowByEquipment([equipment.id], new Date());
    assert.equal(inUseMap.get(equipment.id) ?? 0, 0);

    const serialized = serializeEquipmentRow(afterSale, null, inUseMap.get(equipment.id) ?? 0);
    assert.equal(serialized.saleEnabled, true);
    assert.equal(serialized.salePackSize, 4);

    await prisma.$transaction((tx) => clearBookingAddons(tx, bookingId));
    const restored = await prisma.equipment.findUnique({ where: { id: equipment.id } });
    assert.equal(restored?.quantityTotal, originalTotal);
  } finally {
    await cleanupBooking(bookingId);
    await prisma.equipment.update({
      where: { id: equipment.id },
      data: {
        quantityTotal: originalTotal,
        ...originalSale
      }
    });
  }
});
