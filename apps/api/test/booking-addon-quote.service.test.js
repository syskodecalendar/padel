import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db.js";
import { buildAddonQuote } from "../src/services/bookingPricingService.js";
import { equipmentAvailableQuantityForWindow } from "../src/services/equipmentService.js";
import {
  reservedQuantitiesByEquipmentForWindow
} from "../src/services/equipmentService.js";
import { allocateBookingId } from "../src/services/bookingReferenceService.js";

function equipment(overrides = {}) {
  return {
    id: "eq-1",
    name: "Racket",
    status: "ACTIVE",
    quantityTotal: 10,
    quantityReserved: 2,
    sessionRateMinor: 500n,
    ...overrides
  };
}

test("buildAddonQuote charges qty * session rate for a 60-minute booking", () => {
  const equipmentById = new Map([[equipment().id, equipment()]]);
  const result = buildAddonQuote({
    addonItems: [{ equipmentId: "eq-1", quantity: 2 }],
    equipmentById,
    durationMinutes: 60
  });

  assert.equal(result.addonMinor, 1000n);
  assert.equal(result.addonLines.length, 1);
  assert.equal(result.addonLines[0].lineTotalMinor, "1000");
  assert.equal(result.addonLines[0].availableQuantity, 8);
  assert.equal(result.addonIssues.length, 0);
});

test("buildAddonQuote charges flat session rate for 60/90/120 minute bookings", () => {
  const equipmentById = new Map([[equipment().id, equipment()]]);
  const oneHour = buildAddonQuote({
    addonItems: [{ equipmentId: "eq-1", quantity: 1 }],
    equipmentById,
    durationMinutes: 60
  });
  const ninetyMinutes = buildAddonQuote({
    addonItems: [{ equipmentId: "eq-1", quantity: 1 }],
    equipmentById,
    durationMinutes: 90
  });
  const twoHours = buildAddonQuote({
    addonItems: [{ equipmentId: "eq-1", quantity: 1 }],
    equipmentById,
    durationMinutes: 120
  });

  assert.equal(oneHour.addonMinor, 500n);
  assert.equal(ninetyMinutes.addonMinor, 500n);
  assert.equal(twoHours.addonMinor, 500n);
});

test("buildAddonQuote rejects quantities above available stock", () => {
  const equipmentById = new Map([[equipment().id, equipment()]]);
  const result = buildAddonQuote({
    addonItems: [{ equipmentId: "eq-1", quantity: 9 }],
    equipmentById,
    durationMinutes: 60
  });

  assert.equal(result.addonMinor, 0n);
  assert.equal(result.addonLines.length, 0);
  assert.equal(result.addonIssues.length, 1);
  assert.equal(result.addonIssues[0].code, "INSUFFICIENT_EQUIPMENT_STOCK");
  assert.equal(result.addonIssues[0].availableQuantity, 8);
});

test("buildAddonQuote flags inactive equipment", () => {
  const equipmentById = new Map([[equipment().id, equipment({ status: "INACTIVE" })]]);
  const result = buildAddonQuote({
    addonItems: [{ equipmentId: "eq-1", quantity: 1 }],
    equipmentById,
    durationMinutes: 60
  });

  assert.equal(result.addonIssues[0].code, "EQUIPMENT_INACTIVE");
});

test("buildAddonQuote uses time-window reserved map instead of global quantityReserved", () => {
  const eq = equipment({ quantityTotal: 10, quantityReserved: 10 });
  const equipmentById = new Map([[eq.id, eq]]);
  const reservedByEquipmentId = new Map([[eq.id, 2]]);
  const result = buildAddonQuote({
    addonItems: [{ equipmentId: eq.id, quantity: 8 }],
    equipmentById,
    durationMinutes: 60,
    reservedByEquipmentId
  });

  assert.equal(result.addonIssues.length, 0);
  assert.equal(result.addonLines[0].availableQuantity, 8);
});

test("buildAddonQuote rejects when window reserved leaves insufficient stock", () => {
  const eq = equipment({ quantityTotal: 4, quantityReserved: 0 });
  const equipmentById = new Map([[eq.id, eq]]);
  const reservedByEquipmentId = new Map([[eq.id, 3]]);
  const result = buildAddonQuote({
    addonItems: [{ equipmentId: eq.id, quantity: 2 }],
    equipmentById,
    durationMinutes: 60,
    reservedByEquipmentId
  });

  assert.equal(result.addonIssues.length, 1);
  assert.equal(result.addonIssues[0].code, "INSUFFICIENT_EQUIPMENT_STOCK");
  assert.equal(result.addonIssues[0].availableQuantity, 1);
});

test("equipmentAvailableQuantityForWindow subtracts overlap reserved only", () => {
  const eq = equipment({ quantityTotal: 6 });
  assert.equal(equipmentAvailableQuantityForWindow(eq, 2), 4);
});

test("reservedQuantitiesByEquipmentForWindow ignores non-overlapping bookings", async () => {
  const eq = await prisma.equipment.findFirst({ where: { status: "ACTIVE", quantityTotal: { gte: 4 } } });
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  const user = await prisma.user.findFirst();
  if (!eq || !court || !user) {
    assert.ok(true, "skipped: missing equipment, court, or user");
    return;
  }

  const morningStart = new Date("2030-07-01T09:00:00.000Z");
  const morningEnd = new Date("2030-07-01T10:00:00.000Z");
  const afternoonStart = new Date("2030-07-01T14:00:00.000Z");
  const afternoonEnd = new Date("2030-07-01T15:00:00.000Z");

  const bookingId = await prisma.$transaction((tx) => allocateBookingId(tx, morningStart));
  const morningBooking = await prisma.booking.create({
    data: {
      id: bookingId,
      clubId: court.clubId,
      courtId: court.id,
      userId: user.id,
      startTime: morningStart,
      endTime: morningEnd,
      bookingDate: new Date(Date.UTC(2030, 6, 1)),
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
  await prisma.bookingAddon.create({
    data: {
      bookingId: morningBooking.id,
      equipmentId: eq.id,
      name: eq.name,
      quantity: 2,
      durationMinutes: 60,
      unitRateMinor: 0n,
      totalMinor: 0n
    }
  });

  try {
    const afternoonReserved = await reservedQuantitiesByEquipmentForWindow({
      equipmentIds: [eq.id],
      startTime: afternoonStart,
      endTime: afternoonEnd
    });
    assert.equal(afternoonReserved.get(eq.id) ?? 0, 0);

    const morningReserved = await reservedQuantitiesByEquipmentForWindow({
      equipmentIds: [eq.id],
      startTime: morningStart,
      endTime: morningEnd
    });
    assert.equal(morningReserved.get(eq.id), 2);

    const equipmentById = new Map([[eq.id, eq]]);
    const quoteAfternoon = buildAddonQuote({
      addonItems: [{ equipmentId: eq.id, quantity: 2 }],
      equipmentById,
      durationMinutes: 60,
      reservedByEquipmentId: afternoonReserved
    });
    assert.equal(quoteAfternoon.addonIssues.length, 0);

    const quoteMorningEdit = buildAddonQuote({
      addonItems: [{ equipmentId: eq.id, quantity: 2 }],
      equipmentById,
      durationMinutes: 60,
      reservedByEquipmentId: await reservedQuantitiesByEquipmentForWindow({
        equipmentIds: [eq.id],
        startTime: morningStart,
        endTime: morningEnd,
        excludeBookingId: morningBooking.id
      })
    });
    assert.equal(quoteMorningEdit.addonIssues.length, 0);
  } finally {
    await prisma.bookingAddon.deleteMany({ where: { bookingId: morningBooking.id } });
    await prisma.booking.delete({ where: { id: morningBooking.id } }).catch(() => undefined);
  }
});

test("buildAddonQuote prices SALE packs without duration", () => {
  const eq = equipment({
    saleEnabled: true,
    salePackSize: 4,
    salePackPriceMinor: 1200n,
    quantityReserved: 0,
    quantityTotal: 20
  });
  const equipmentById = new Map([[eq.id, eq]]);
  const sixty = buildAddonQuote({
    addonItems: [{ equipmentId: eq.id, quantity: 2, fulfillmentType: "SALE" }],
    equipmentById,
    durationMinutes: 60
  });
  const twoHours = buildAddonQuote({
    addonItems: [{ equipmentId: eq.id, quantity: 2, fulfillmentType: "SALE" }],
    equipmentById,
    durationMinutes: 120
  });

  assert.equal(sixty.addonMinor, 2400n);
  assert.equal(twoHours.addonMinor, 2400n);
  assert.equal(sixty.addonLines[0].fulfillmentType, "SALE");
  assert.equal(sixty.addonLines[0].packSize, 4);
});

test("buildAddonQuote allows rent and sale of the same SKU", () => {
  const eq = equipment({
    rentEnabled: true,
    saleEnabled: true,
    salePackSize: 4,
    salePackPriceMinor: 800n,
    quantityReserved: 0,
    quantityTotal: 10
  });
  const equipmentById = new Map([[eq.id, eq]]);
  const result = buildAddonQuote({
    addonItems: [
      { equipmentId: eq.id, quantity: 2, fulfillmentType: "RENT" },
      { equipmentId: eq.id, quantity: 1, fulfillmentType: "SALE" }
    ],
    equipmentById,
    durationMinutes: 90
  });

  assert.equal(result.addonIssues.length, 0);
  assert.equal(result.addonLines.length, 2);
  assert.equal(result.addonMinor, 1000n + 800n);
});

test("buildAddonQuote rejects rent plus sale that exceed free units", () => {
  const eq = equipment({
    saleEnabled: true,
    salePackSize: 4,
    salePackPriceMinor: 800n,
    quantityReserved: 0,
    quantityTotal: 5
  });
  const result = buildAddonQuote({
    addonItems: [
      { equipmentId: eq.id, quantity: 2, fulfillmentType: "RENT" },
      { equipmentId: eq.id, quantity: 1, fulfillmentType: "SALE" }
    ],
    equipmentById: new Map([[eq.id, eq]]),
    durationMinutes: 60
  });
  assert.equal(result.addonIssues.length, 1);
  assert.equal(result.addonIssues[0].code, "INSUFFICIENT_EQUIPMENT_STOCK");
});

test("buildAddonQuote rejects SALE when sale is disabled", () => {
  const eq = equipment({ saleEnabled: false, quantityReserved: 0 });
  const result = buildAddonQuote({
    addonItems: [{ equipmentId: eq.id, quantity: 1, fulfillmentType: "SALE" }],
    equipmentById: new Map([[eq.id, eq]]),
    durationMinutes: 60
  });
  assert.equal(result.addonIssues[0].code, "EQUIPMENT_SALE_DISABLED");
});
