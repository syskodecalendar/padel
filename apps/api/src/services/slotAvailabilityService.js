import { prisma } from "../db.js";
import { tournamentReservations } from "./growth/courtReservations.js";
import { HttpError } from "../errors/httpError.js";
import { buildCourtSegmentMap, buildEndTimeIso, buildStartTimeIso } from "./bookingWindowService.js";

function dateStrFromInstant(instant) {
  return `${instant.getUTCFullYear()}-${String(instant.getUTCMonth() + 1).padStart(2, "0")}-${String(instant.getUTCDate()).padStart(2, "0")}`;
}

function intervalsOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

async function loadSlotContext({ courtId, startTime, endTime, excludeBookingId }) {
  const dateStr = dateStrFromInstant(startTime);
  const dayOfWeek = startTime.getUTCDay();
  const dayStart = new Date(Date.UTC(startTime.getUTCFullYear(), startTime.getUTCMonth(), startTime.getUTCDate()));
  const dayEnd = new Date(Date.UTC(startTime.getUTCFullYear(), startTime.getUTCMonth(), startTime.getUTCDate() + 1));

  const [templates, blocks, bookings, tournamentMatches] = await Promise.all([
    prisma.courtSlotTemplate.findMany({
      where: { courtId, dayOfWeek, isActive: true }
    }),
    prisma.slotBlock.findMany({
      where: {
        courtId,
        blockDate: { gte: dayStart, lt: dayEnd },
        releasedAt: null
      }
    }),
    prisma.booking.findMany({
      where: {
        courtId,
        status: { in: ["CONFIRMED", "COMPLETED"] },
        startTime: { lt: endTime },
        endTime: { gt: startTime },
        ...(excludeBookingId ? { id: { not: excludeBookingId } } : {})
      }
    }),
    tournamentReservations({courtIds:[courtId],startTime,endTime})
  ]);

  const blockedTemplateIds = new Set(
    blocks.filter((b) => b.slotTemplateId).map((b) => b.slotTemplateId)
  );
  const blockedCourtIds = new Set(
    blocks.filter((b) => !b.slotTemplateId).map((b) => b.courtId)
  );

  const segmentsByStart = buildCourtSegmentMap({
    dateStr,
    templates,
    blockedTemplateIds,
    blockedCourtIds,
    bookings:[...bookings,...tournamentMatches]
  });

  return { dateStr, segmentsByStart, templates };
}

/**
 * Ensures the requested court time range fits available template segments
 * (not admin-blocked and not booked by another active booking).
 */
export async function assertBookingSlotAllowed({
  courtId,
  startTime,
  endTime,
  excludeBookingId
}) {
  const start = startTime instanceof Date ? startTime : new Date(startTime);
  const end = endTime instanceof Date ? endTime : new Date(endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw HttpError.badRequest("Invalid booking time range", "INVALID_TIME_RANGE");
  }

  const court = await prisma.court.findUnique({ where: { id: courtId }, select: { id: true, isActive: true } });
  if (!court?.isActive) {
    throw HttpError.conflict("Court is not available", "COURT_UNAVAILABLE");
  }

  const { dateStr, segmentsByStart } = await loadSlotContext({
    courtId,
    startTime: start,
    endTime: end,
    excludeBookingId
  });

  const bookingStartMs = start.getTime();
  const bookingEndMs = end.getTime();
  let overlappingSegments = 0;

  for (const segment of segmentsByStart.values()) {
    const segStartMs = new Date(buildStartTimeIso(dateStr, segment.template.startLocalTime)).getTime();
    const segEndMs = new Date(buildEndTimeIso(dateStr, segment.template.endLocalTime)).getTime();
    if (!intervalsOverlap(bookingStartMs, bookingEndMs, segStartMs, segEndMs)) continue;

    overlappingSegments += 1;
    if (!segment.available) {
      throw HttpError.conflict(
        segment.isBooked
          ? "Selected time overlaps an existing booking"
          : "Selected time is blocked by the club",
        segment.isBooked ? "SLOT_UNAVAILABLE" : "SLOT_BLOCKED"
      );
    }
  }

  if (overlappingSegments === 0) {
    throw HttpError.conflict("No court slot template covers this time range", "SLOT_UNAVAILABLE");
  }
}

function parseUtcDayBoundsFromDateStr(dateStr) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const dayStart = new Date(Date.UTC(year, month - 1, day));
  const dayEnd = new Date(Date.UTC(year, month - 1, day + 1));
  return { dayStart, dayEnd, dateStr };
}

const ACTIVE_BOOKING_STATUSES = ["CONFIRMED", "COMPLETED"];

/**
 * Prevents admin blocks on slots that already have an active booking.
 */
export async function assertSlotBlockAllowed({ courtId, blockDate, slotTemplateId }) {
  const dateInput = blockDate instanceof Date ? dateStrFromInstant(blockDate) : String(blockDate);
  const { dayStart, dayEnd, dateStr } = parseUtcDayBoundsFromDateStr(dateInput);

  const court = await prisma.court.findUnique({ where: { id: courtId }, select: { id: true } });
  if (!court) {
    throw HttpError.notFound("Court not found", "COURT_NOT_FOUND");
  }

  if (slotTemplateId) {
    const template = await prisma.courtSlotTemplate.findFirst({
      where: { id: slotTemplateId, courtId }
    });
    if (!template) {
      throw HttpError.notFound("Slot template not found for this court", "SLOT_TEMPLATE_NOT_FOUND");
    }

    const segmentStart = new Date(buildStartTimeIso(dateStr, template.startLocalTime));
    const segmentEnd = new Date(buildEndTimeIso(dateStr, template.endLocalTime));
    const booking = await prisma.booking.findFirst({
      where: {
        courtId,
        status: { in: ACTIVE_BOOKING_STATUSES },
        startTime: { lt: segmentEnd },
        endTime: { gt: segmentStart }
      },
      select: { id: true, startTime: true, endTime: true }
    });

    if (booking) {
      throw HttpError.conflict("Cannot block a slot that has an existing booking", "SLOT_HAS_BOOKING", {
        bookingId: booking.id
      });
    }
    return;
  }

  const booking = await prisma.booking.findFirst({
    where: {
      courtId,
      status: { in: ACTIVE_BOOKING_STATUSES },
      startTime: { lt: dayEnd },
      endTime: { gt: dayStart }
    },
    select: { id: true }
  });

  if (booking) {
    throw HttpError.conflict("Cannot block a court while it has bookings on this date", "SLOT_HAS_BOOKING", {
      bookingId: booking.id
    });
  }
}
