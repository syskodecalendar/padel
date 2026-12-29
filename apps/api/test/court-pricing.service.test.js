import test from "node:test";
import assert from "node:assert/strict";
import {
  bandContainsStart,
  bookingFitsBand,
  buildSchedulePayloadFromBands,
  getSlotStartsFromBands,
  validateBandsNoOverlap,
  DEFAULT_CLIENT_BANDS
} from "../src/services/courtPricingService.js";

test("bandContainsStart respects day and evening windows", () => {
  const day = DEFAULT_CLIENT_BANDS[0];
  const evening = DEFAULT_CLIENT_BANDS[1];
  assert.equal(bandContainsStart(day, "10:00"), true);
  assert.equal(bandContainsStart(day, "14:30"), true);
  assert.equal(bandContainsStart(day, "15:00"), false);
  assert.equal(bandContainsStart(evening, "15:00"), true);
  assert.equal(bandContainsStart(evening, "23:30"), true);
  assert.equal(bandContainsStart(evening, "09:30"), false);
});

test("bookingFitsBand requires booking end before band close", () => {
  const day = DEFAULT_CLIENT_BANDS[0];
  assert.equal(bookingFitsBand(day, "14:00", 60), true);
  assert.equal(bookingFitsBand(day, "13:30", 90), true);
  assert.equal(bookingFitsBand(day, "14:00", 90), false);
  assert.equal(bookingFitsBand(day, "14:30", 60), false);
  const evening = DEFAULT_CLIENT_BANDS[1];
  assert.equal(bookingFitsBand(evening, "23:00", 60), true);
  assert.equal(bookingFitsBand(evening, "23:00", 120), false);
});

test("validateBandsNoOverlap rejects overlapping bands", () => {
  assert.throws(
    () => validateBandsNoOverlap([
      { label: "A", startLocalTime: "10:00", endLocalTime: "16:00", isActive: true },
      { label: "B", startLocalTime: "15:00", endLocalTime: "00:00", isActive: true }
    ]),
    /overlap/i
  );
});

test("validateBandsNoOverlap allows adjacent bands", () => {
  assert.doesNotThrow(() => validateBandsNoOverlap(DEFAULT_CLIENT_BANDS));
});

test("getSlotStartsFromBands omits gaps between segments", () => {
  const bands = [
    { label: "Morning", startLocalTime: "10:00", endLocalTime: "12:00", isActive: true },
    { label: "Afternoon", startLocalTime: "14:00", endLocalTime: "16:00", isActive: true },
    { label: "Evening", startLocalTime: "18:00", endLocalTime: "22:00", isActive: true }
  ];
  const starts = getSlotStartsFromBands(bands);
  assert.ok(!starts.includes("12:00"));
  assert.ok(!starts.includes("12:30"));
  assert.ok(!starts.includes("13:00"));
  assert.ok(!starts.includes("13:30"));
  assert.ok(!starts.includes("16:00"));
  assert.ok(!starts.includes("17:30"));
  assert.equal(starts[0], "10:00");
  assert.equal(starts.includes("11:30"), true);
  assert.equal(starts.includes("14:00"), true);
  assert.equal(starts.includes("21:30"), true);
});

test("getSlotStartsFromBands keeps adjacent bands continuous without duplicates", () => {
  const starts = getSlotStartsFromBands(DEFAULT_CLIENT_BANDS);
  const unique = new Set(starts);
  assert.equal(unique.size, starts.length);
  assert.equal(starts[0], "10:00");
  assert.equal(starts[starts.length - 1], "23:30");
  assert.equal(starts.includes("15:00"), true);
  assert.equal(starts.includes("14:30"), true);
});

test("DEFAULT_CLIENT_BANDS produce same slot count as continuous 10:00–00:00 window", () => {
  const starts = getSlotStartsFromBands(DEFAULT_CLIENT_BANDS);
  assert.equal(starts.length, 28);
});

test("buildSchedulePayloadFromBands applies blockedSlotStarts only to generated slots", () => {
  const bands = [
    { label: "Day", startLocalTime: "10:00", endLocalTime: "12:00", isActive: true }
  ];
  const blockedByStart = new Map([["10:00", true], ["13:00", true]]);
  const { templates } = buildSchedulePayloadFromBands(bands, blockedByStart);
  const day0 = templates.filter((t) => t.dayOfWeek === 0);
  const blocked = day0.filter((t) => t.isBlockedDefault);
  assert.equal(blocked.length, 1);
  assert.equal(blocked[0].startLocalTime, "10:00");
});

test("DEFAULT_CLIENT_BANDS tier fils match client BHD table", () => {
  const tierMinor = (band, durationMinutes) =>
    band.tiers.find((t) => t.durationMinutes === durationMinutes)?.priceMinor;
  const [day, evening] = DEFAULT_CLIENT_BANDS;
  assert.equal(tierMinor(day, 60), 1300);
  assert.equal(tierMinor(day, 90), 1700);
  assert.equal(tierMinor(day, 120), 2500);
  assert.equal(tierMinor(evening, 60), 1600);
  assert.equal(tierMinor(evening, 90), 2000);
  assert.equal(tierMinor(evening, 120), 2800);
});
