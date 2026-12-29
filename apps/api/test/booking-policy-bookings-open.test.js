import test from "node:test";
import assert from "node:assert/strict";
import { assertBookingsOpenForClub } from "../src/services/bookingPolicyService.js";
import { prisma } from "../src/db.js";

test("assertBookingsOpenForClub skips check for admin", async () => {
  await assert.doesNotReject(() => assertBookingsOpenForClub("any-club", { isAdmin: true }));
});

test("assertBookingsOpenForClub throws BOOKINGS_CLOSED when bookings are closed", async () => {
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  if (!court) {
    assert.ok(true, "skipped: no court");
    return;
  }

  const settings = await prisma.clubSettings.findUnique({ where: { clubId: court.clubId } });
  const previousMetadata = settings?.metadata ?? {};

  await prisma.clubSettings.upsert({
    where: { clubId: court.clubId },
    create: {
      clubId: court.clubId,
      metadata: { ...previousMetadata, bookingsOpen: false }
    },
    update: {
      metadata: { ...previousMetadata, bookingsOpen: false }
    }
  });

  try {
    await assert.rejects(
      () => assertBookingsOpenForClub(court.clubId, { isAdmin: false }),
      (err) => {
        assert.equal(err.statusCode, 403);
        assert.equal(err.code, "BOOKINGS_CLOSED");
        return true;
      }
    );
  } finally {
    await prisma.clubSettings.upsert({
      where: { clubId: court.clubId },
      create: { clubId: court.clubId, metadata: previousMetadata },
      update: { metadata: previousMetadata }
    });
  }
});
