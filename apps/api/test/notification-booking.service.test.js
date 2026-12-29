import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBookingNotificationMetadata,
  notifyClubAdminsOfBookingEvent
} from "../src/services/notificationService.js";

test("buildBookingNotificationMetadata includes court, slot, booker, and price", () => {
  const metadata = buildBookingNotificationMetadata({
    booking: {
      id: "BK-001",
      startTime: new Date("2026-05-19T06:30:00.000Z"),
      endTime: new Date("2026-05-19T08:00:00.000Z"),
      totalAmount: 45.5,
      currencyCode: "BHD",
      user: { fullName: "Fatima Al-Mansoori" },
      court: {
        name: "Court A",
        rules: { images: ["file-court-a"] }
      }
    },
    kind: "BOOKING_CREATED"
  });

  assert.equal(metadata.bookingId, "BK-001");
  assert.equal(metadata.courtName, "Court A");
  assert.equal(metadata.courtImageFileId, "file-court-a");
  assert.equal(metadata.bookerName, "Fatima Al-Mansoori");
  assert.equal(metadata.priceAmount, 45.5);
  assert.equal(metadata.currencyCode, "BHD");
  assert.match(metadata.slotLabel, /6:30 AM/);
});

test("notifyClubAdminsOfBookingEvent creates BOOKING channel rows for admins", async () => {
  const { prisma } = await import("../src/db.js");
  const created = [];

  const previousFindMany = prisma.user.findMany;
  const previousCreateMany = prisma.notification.createMany;

  prisma.user.findMany = async () => [{ id: "admin-1" }, { id: "admin-2" }];
  prisma.notification.createMany = async ({ data }) => {
    created.push(...data);
    return { count: data.length };
  };

  try {
    await notifyClubAdminsOfBookingEvent({
      booking: {
        id: "BK-002",
        clubId: "club-1",
        startTime: new Date("2026-05-19T09:00:00.000Z"),
        endTime: new Date("2026-05-19T10:00:00.000Z"),
        totalAmount: 30,
        currencyCode: "BHD",
        user: { fullName: "Omar Ali" },
        court: { name: "Court B", rules: {} }
      },
      kind: "BOOKING_CREATED"
    });

    assert.equal(created.length, 2);
    assert.equal(created[0].channel, "BOOKING");
    assert.equal(created[0].metadata.kind, "BOOKING_CREATED");
    assert.equal(created[0].metadata.bookerName, "Omar Ali");
  } finally {
    prisma.user.findMany = previousFindMany;
    prisma.notification.createMany = previousCreateMany;
  }
});
