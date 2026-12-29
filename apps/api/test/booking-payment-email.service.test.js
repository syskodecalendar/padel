import test from "node:test";
import assert from "node:assert/strict";
import {
  __resetMailgunClientForTests,
  __setMailgunClientForTests,
  TRANSACTIONAL_FROM
} from "../src/services/mailgunService.js";
import { sendGuestEmailOnAdminPaymentConfirmation } from "../src/services/bookingPaymentEmailService.js";

const ENV_KEYS = ["MAILGUN_API_KEY", "MAILGUN_DOMAIN", "MAILGUN_API_URL"];

const sampleBooking = {
  id: "BKNG-010626-0009",
  paymentStatus: "CONFIRMED",
  startTime: new Date("2026-06-01T15:00:00.000Z"),
  endTime: new Date("2026-06-01T16:00:00.000Z"),
  totalAmount: 25,
  currencyCode: "BHD",
  user: { email: "guest@example.com", fullName: "Guest User" },
  court: { name: "Court A" },
  payment: { method: "CASH_ON_ARRIVAL", status: "CONFIRMED" }
};

function saveEnv() {
  return Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
}

function restoreEnv(snapshot) {
  for (const key of ENV_KEYS) {
    if (snapshot[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = snapshot[key];
    }
  }
}

function withMailgunCapture(run) {
  const snapshot = saveEnv();
  process.env.MAILGUN_API_KEY = "key-test";
  process.env.MAILGUN_DOMAIN = "padeltourclub.com";
  const calls = [];
  __setMailgunClientForTests({
    messages: {
      create: async (domain, message) => {
        calls.push({ domain, message });
        return { id: "<msg-test@padeltourclub.com>" };
      }
    }
  });
  return run(calls).finally(() => {
    __resetMailgunClientForTests();
    restoreEnv(snapshot);
  });
}

test.afterEach(() => {
  __resetMailgunClientForTests();
});

test("sendGuestEmailOnAdminPaymentConfirmation sends confirmed email when payment becomes CONFIRMED", async () => {
  const { prisma } = await import("../src/db.js");
  const prevFind = prisma.booking.findUnique;
  prisma.booking.findUnique = async () => sampleBooking;

  try {
    await withMailgunCapture(async (calls) => {
      await sendGuestEmailOnAdminPaymentConfirmation({
        bookingId: sampleBooking.id,
        previousPaymentStatus: "PENDING"
      });
      assert.equal(calls.length, 1);
      assert.equal(calls[0].message.from, TRANSACTIONAL_FROM);
      assert.deepEqual(calls[0].message.to, ["guest@example.com"]);
      assert.match(calls[0].message.subject, /booking confirmed/i);
      assert.doesNotMatch(calls[0].message.html, /counter on arrival/i);
      assert.doesNotMatch(calls[0].message.html, /reception/i);
    });
  } finally {
    prisma.booking.findUnique = prevFind;
  }
});

test("sendGuestEmailOnAdminPaymentConfirmation skips when already CONFIRMED", async () => {
  await withMailgunCapture(async (calls) => {
    await sendGuestEmailOnAdminPaymentConfirmation({
      bookingId: sampleBooking.id,
      previousPaymentStatus: "CONFIRMED"
    });
    assert.equal(calls.length, 0);
  });
});

test("sendGuestEmailOnAdminPaymentConfirmation skips when guest has no email", async () => {
  const { prisma } = await import("../src/db.js");
  const prevFind = prisma.booking.findUnique;
  prisma.booking.findUnique = async () => ({
    ...sampleBooking,
    user: { email: null, fullName: "Guest User" }
  });

  try {
    await withMailgunCapture(async (calls) => {
      await sendGuestEmailOnAdminPaymentConfirmation({
        bookingId: sampleBooking.id,
        previousPaymentStatus: "PENDING"
      });
      assert.equal(calls.length, 0);
    });
  } finally {
    prisma.booking.findUnique = prevFind;
  }
});
