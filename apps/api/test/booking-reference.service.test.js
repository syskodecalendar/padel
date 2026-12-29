import test from "node:test";
import assert from "node:assert/strict";
import {
  allocateBookingId,
  buildBookingId,
  formatBookingDateKey
} from "../src/services/bookingReferenceService.js";

test("formatBookingDateKey uses DDMMYY in UTC", () => {
  const key = formatBookingDateKey(new Date("2026-05-12T10:30:00.000Z"));
  assert.equal(key, "120526");
});

test("buildBookingId formats BKNG-DDMMYY-XXXX", () => {
  assert.equal(buildBookingId("120526", 1), "BKNG-120526-0001");
  assert.equal(buildBookingId("120526", 42), "BKNG-120526-0042");
});

test("allocateBookingId increments the daily sequence", async () => {
  const calls = [];
  const tx = {
    booking: {
      findFirst: async ({ where }) => {
        calls.push(where.id.startsWith);
        if (calls.length === 1) {
          return { id: "BKNG-120526-0003" };
        }
        return null;
      }
    }
  };

  const nextId = await allocateBookingId(tx, new Date("2026-05-12T10:30:00.000Z"));
  assert.equal(nextId, "BKNG-120526-0004");
  assert.equal(calls[0], "BKNG-120526-");
});
