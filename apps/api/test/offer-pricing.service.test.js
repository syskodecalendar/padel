import test from "node:test";
import assert from "node:assert/strict";
import {
  offerAppliesToBooking,
  computeDiscountMinorForOffer,
  findApplicableOffers,
  resolveOfferHints
} from "../src/services/bookingPricingService.js";

const DAY_KEYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function baseOffer(overrides = {}) {
  return {
    id: "offer-1",
    status: "ACTIVE",
    clubId: "club-1",
    title: "Morning special",
    discountType: "PERCENTAGE",
    discountValueMinor: 0n,
    discountPercentBps: 2000,
    activeFromDate: new Date("2026-01-01T00:00:00.000Z"),
    activeToDate: new Date("2026-12-31T23:59:59.999Z"),
    daysOfWeek: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    timeWindows: [{ startTime: "06:00", endTime: "10:00" }],
    courts: [{ courtId: "court-a" }],
    priority: 5,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides
  };
}

test("offerAppliesToBooking matches weekday, time window, and court", () => {
  const offer = baseOffer();
  const monday8am = new Date("2026-05-11T08:00:00.000Z");
  assert.equal(
    offerAppliesToBooking({ offer, courtId: "court-a", startTime: monday8am }),
    true
  );
  assert.equal(
    offerAppliesToBooking({ offer, courtId: "court-b", startTime: monday8am }),
    false
  );
});

test("offerAppliesToBooking includes the full activeToDate calendar day", () => {
  const offer = baseOffer({
    activeFromDate: new Date("2026-06-08T00:00:00.000Z"),
    activeToDate: new Date("2026-06-08T00:00:00.000Z"),
    daysOfWeek: ["Mon"],
    timeWindows: [{ startTime: "13:00", endTime: "23:00" }],
    courts: []
  });
  const mondayAfternoon = new Date("2026-06-08T13:30:00.000Z");
  assert.equal(
    offerAppliesToBooking({ offer, courtId: "court-a", startTime: mondayAfternoon }),
    true
  );
});

test("offerAppliesToBooking rejects slot outside time window", () => {
  const offer = baseOffer();
  const mondayNoon = new Date("2026-05-11T12:00:00.000Z");
  assert.equal(
    offerAppliesToBooking({ offer, courtId: "court-a", startTime: mondayNoon }),
    false
  );
});

test("offerAppliesToBooking allows all courts when none linked", () => {
  const offer = baseOffer({ courts: [] });
  const startTime = new Date("2026-05-11T08:00:00.000Z");
  assert.equal(
    offerAppliesToBooking({ offer, courtId: "any-court", startTime }),
    true
  );
});

test("computeDiscountMinorForOffer caps flat discount at subtotal", () => {
  const offer = baseOffer({
    discountType: "FLAT",
    discountValueMinor: 5000n,
    discountPercentBps: 0
  });
  assert.equal(computeDiscountMinorForOffer(offer, 3000n), 3000n);
});

test("computeDiscountMinorForOffer applies percentage to subtotal", () => {
  const offer = baseOffer({ discountPercentBps: 2500 });
  assert.equal(computeDiscountMinorForOffer(offer, 10000n), 2500n);
});

test("resolveOfferHints marks slots with applicable offers on any court", () => {
  const offer = baseOffer({ courts: [] });
  const monday8am = new Date("2026-05-11T08:00:00.000Z");
  const mondayNoon = new Date("2026-05-11T12:00:00.000Z");

  const hints = resolveOfferHints({
    offers: [offer],
    slots: [
      { id: "08:00", startTimeIso: monday8am.toISOString() },
      { id: "12:00", startTimeIso: mondayNoon.toISOString() }
    ],
    courtIds: [],
    allClubCourtIds: ["court-a", "court-b"]
  });

  assert.deepEqual(hints.slotsWithOffers, ["08:00"]);
  assert.deepEqual(hints.courtsWithOffers, []);
});

test("resolveOfferHints uses per-slot courtIds for potential slot badges", () => {
  const offer = baseOffer();
  const monday8am = new Date("2026-05-11T08:00:00.000Z");
  const mondayNoon = new Date("2026-05-11T12:00:00.000Z");

  const hints = resolveOfferHints({
    offers: [offer],
    slots: [
      {
        id: "08:00",
        startTimeIso: monday8am.toISOString(),
        courtIds: ["court-a"]
      },
      {
        id: "12:00",
        startTimeIso: mondayNoon.toISOString(),
        courtIds: ["court-b"]
      }
    ],
    courtIds: ["court-a", "court-b"],
    allClubCourtIds: []
  });

  assert.deepEqual(hints.slotsWithOffers, ["08:00"]);
  assert.deepEqual(hints.courtsWithOffers, []);
});

test("resolveOfferHints marks courts for a selected slot", () => {
  const offer = baseOffer();
  const monday8am = new Date("2026-05-11T08:00:00.000Z");

  const hints = resolveOfferHints({
    offers: [offer],
    slots: [{ id: "08:00", startTimeIso: monday8am.toISOString() }],
    courtIds: ["court-a", "court-b"],
    allClubCourtIds: []
  });

  assert.deepEqual(hints.slotsWithOffers, ["08:00"]);
  assert.deepEqual(hints.courtsWithOffers, ["court-a"]);
});

test("findApplicableOffers sorts by priority descending", async () => {
  const monday8am = new Date("2026-05-11T08:00:00.000Z");
  const dayKey = DAY_KEYS[monday8am.getUTCDay()];

  const low = baseOffer({
    id: "low",
    priority: 1,
    daysOfWeek: [dayKey],
    courts: []
  });
  const high = baseOffer({
    id: "high",
    priority: 10,
    daysOfWeek: [dayKey],
    courts: []
  });

  const { prisma } = await import("../src/db.js");
  const previous = prisma.offer.findMany;
  prisma.offer.findMany = async () => [low, high];

  try {
    const applicable = await findApplicableOffers({
      clubId: "club-1",
      courtId: "court-a",
      startTime: monday8am
    });
    assert.equal(applicable.length, 2);
    assert.equal(applicable[0].id, "high");
    assert.equal(applicable[1].id, "low");
  } finally {
    prisma.offer.findMany = previous;
  }
});
