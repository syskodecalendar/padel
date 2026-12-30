import { prisma } from "../db.js";
import { tournamentReservations } from "./growth/courtReservations.js";
import { HttpError } from "../errors/httpError.js";
import { leadTimeMinutesFromPolicy } from "./bookingPolicyService.js";
import {
  bandContainsStart,
  bookingFitsBand,
  DEFAULT_DURATION_MINUTES,
  getIndicativeTierPriceMinorFromCourt,
  listAllowedDurationsFromCourt
} from "./courtPricingService.js";
import { computeOfferHints } from "./bookingPricingService.js";

const LEGACY_DURATION_STEPS = [60, 90, 120, 150, 180];
const MIN_DURATION = 60;
const MAX_DURATION = 180;
const DEFAULT_CLUB_TIMEZONE = "Asia/Bahrain";

export function resolveSlotTimezone(settingsTimezone) {
  const tz = settingsTimezone?.trim();
  if (!tz || tz === "UTC") return DEFAULT_CLUB_TIMEZONE;
  return tz;
}

function parseLocalTime(value) {
  const [hours, minutes] = String(value).split(":").map(Number);
  return hours * 60 + (minutes || 0);
}

function formatLocalTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatLabel12h(localTime) {
  const [hoursRaw, minutesRaw] = localTime.split(":").map(Number);
  const minutes = String(minutesRaw).padStart(2, "0");
  const meridiem = hoursRaw >= 12 ? "PM" : "AM";
  let hour12 = hoursRaw % 12;
  if (hour12 === 0) hour12 = 12;
  return `${hour12}:${minutes} ${meridiem}`;
}

function todayDateKeyInTimezone(timezone) {
  try {
    return new Date().toLocaleDateString("en-CA", { timeZone: timezone });
  } catch {
    return todayDateKeyInTimezone(DEFAULT_CLUB_TIMEZONE);
  }
}

function currentLocalMinutes(timezone) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(new Date());
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return hour * 60 + minute;
  } catch {
    return currentLocalMinutes(DEFAULT_CLUB_TIMEZONE);
  }
}

function normalizeLeadOpts(leadOpts) {
  if (leadOpts == null) {
    return { leadTimeCutoff: null, leadMinutes: 0, timezone: DEFAULT_CLUB_TIMEZONE };
  }
  if (leadOpts instanceof Date) {
    return { leadTimeCutoff: leadOpts, leadMinutes: 0, timezone: DEFAULT_CLUB_TIMEZONE };
  }
  return {
    leadTimeCutoff: leadOpts.leadTimeCutoff ?? null,
    leadMinutes: leadOpts.leadMinutes ?? 0,
    timezone: leadOpts.timezone ?? DEFAULT_CLUB_TIMEZONE
  };
}

function shouldSkipStartForBookingWindow({ dateStr, localTime, timezone, leadMinutes, leadTimeCutoff }) {
  const isToday = dateStr === todayDateKeyInTimezone(timezone);
  if (isToday) {
    const slotMins = parseLocalTime(localTime);
    const nowMins = currentLocalMinutes(timezone);
    if (slotMins <= nowMins) return true;
    if (leadMinutes > 0 && slotMins < nowMins + leadMinutes) return true;
    return false;
  }
  if (leadTimeCutoff && new Date(buildStartTimeIso(dateStr, localTime)) < leadTimeCutoff) {
    return true;
  }
  return false;
}

export function buildStartTimeIso(dateStr, localTime) {
  return `${dateStr}T${localTime}:00.000Z`;
}

/** Template/rate-band end `"00:00"` means midnight close (end of day), not start-of-day. */
export function templateEndMinutes(endLocalTime) {
  if (endLocalTime === "00:00") return 24 * 60;
  return parseLocalTime(endLocalTime);
}

/** ISO end for a template segment; midnight close lands on the next calendar day. */
export function buildEndTimeIso(dateStr, endLocalTime) {
  if (endLocalTime === "00:00") {
    const [year, month, day] = dateStr.split("-").map(Number);
    const next = new Date(Date.UTC(year, month - 1, day + 1));
    const nextDateStr = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
    return buildStartTimeIso(nextDateStr, "00:00");
  }
  return buildStartTimeIso(dateStr, endLocalTime);
}

/** Map real instant to club wall clock encoded as pseudo-UTC (matches stored booking times). */
export function clubWallClockInstant(at = new Date(), timezone = DEFAULT_CLUB_TIMEZONE) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    }).formatToParts(at);
    const pick = (type) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return new Date(Date.UTC(pick("year"), pick("month") - 1, pick("day"), pick("hour"), pick("minute"), pick("second")));
  } catch {
    return at instanceof Date ? at : new Date(at);
  }
}

function parseUtcDayBounds(dateStr) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const dayStart = new Date(Date.UTC(year, month - 1, day));
  const dayEnd = new Date(Date.UTC(year, month - 1, day + 1));
  return { dayStart, dayEnd, dayOfWeek: dayStart.getUTCDay() };
}

function intervalsOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

function bookingOverlapsSegment(booking, segmentStart, segmentEnd) {
  const start = booking.startTime.getTime();
  const end = booking.endTime.getTime();
  return intervalsOverlap(start, end, segmentStart.getTime(), segmentEnd.getTime());
}

export function buildCourtSegmentMap({
  dateStr,
  templates,
  blockedTemplateIds,
  blockedCourtIds,
  bookings
}) {
  const segmentsByStart = new Map();
  for (const template of templates) {
    if (!template.isActive) continue;
    const startMinutes = parseLocalTime(template.startLocalTime);
    const endMinutes = templateEndMinutes(template.endLocalTime);
    if (endMinutes <= startMinutes) continue;

    const segmentStart = new Date(buildStartTimeIso(dateStr, template.startLocalTime));
    const segmentEnd = new Date(buildEndTimeIso(dateStr, template.endLocalTime));
    const blocked = blockedCourtIds.has(template.courtId)
      || blockedTemplateIds.has(template.id)
      || template.isBlockedDefault;
    const booked = bookings.some((booking) => (
      booking.courtId === template.courtId && bookingOverlapsSegment(booking, segmentStart, segmentEnd)
    ));

    segmentsByStart.set(template.startLocalTime, {
      template,
      startMinutes,
      endMinutes,
      isBooked: booked,
      available: !blocked && !booked
    });
  }
  return segmentsByStart;
}

export function courtSupportsDuration(segmentsByStart, startLocalTime, durationMinutes) {
  const startMinutes = parseLocalTime(startLocalTime);
  const endMinutes = startMinutes + durationMinutes;
  for (let cursor = startMinutes; cursor < endMinutes; cursor += 30) {
    const key = formatLocalTime(cursor);
    const segment = segmentsByStart.get(key);
    if (!segment?.available) return false;
  }
  return true;
}

function durationAllowedForCourtWindow(
  { court, rateBands, allowedDurations, segmentsByStart },
  startLocalTime,
  durationMinutes
) {
  if (!courtSupportsDuration(segmentsByStart, startLocalTime, durationMinutes)) {
    return false;
  }
  if (court.pricingMode !== "DURATION_TIER") {
    return LEGACY_DURATION_STEPS.includes(durationMinutes);
  }
  const band = rateBands?.find((b) => bandContainsStart(b, startLocalTime));
  if (!band) return false;
  if (!bookingFitsBand(band, startLocalTime, durationMinutes)) return false;
  return band.tiers?.some((t) => t.durationMinutes === durationMinutes) ?? false;
}

export function maxDurationForCourt(courtWindow, startLocalTime) {
  const { allowedDurations } = courtWindow;
  let max = 0;
  for (const duration of allowedDurations) {
    if (durationAllowedForCourtWindow(courtWindow, startLocalTime, duration)) {
      max = duration;
    }
  }
  return max;
}

export function courtsAvailableAtSlot(courtWindows, localTime) {
  const courtIds = [];
  for (const courtWindow of courtWindows) {
    const segment = courtWindow.segmentsByStart.get(localTime);
    if (!segment?.available) continue;
    if (!durationAllowedForCourtWindow(courtWindow, localTime, MIN_DURATION)) continue;
    courtIds.push(courtWindow.court.id);
  }
  return courtIds;
}

function resolveClubIdFromCourts(courts, clubId) {
  if (clubId) return clubId;
  return courts.find((court) => court.clubId)?.clubId ?? null;
}

export function aggregateStartTimes(dateStr, courtWindows, leadOpts = null) {
  const { leadTimeCutoff, leadMinutes, timezone } = normalizeLeadOpts(leadOpts);
  const byTime = new Map();
  for (const courtWindow of courtWindows) {
    const { segmentsByStart } = courtWindow;
    for (const [localTime, segment] of segmentsByStart.entries()) {
      if (!segment.available) continue;
      if (!durationAllowedForCourtWindow(courtWindow, localTime, MIN_DURATION)) continue;
      if (shouldSkipStartForBookingWindow({
        dateStr,
        localTime,
        timezone,
        leadMinutes,
        leadTimeCutoff
      })) {
        continue;
      }

      const existing = byTime.get(localTime) ?? {
        localTime,
        label: formatLabel12h(localTime),
        startTimeIso: buildStartTimeIso(dateStr, localTime),
        courtsAvailableCount: 0
      };
      existing.courtsAvailableCount += 1;
      byTime.set(localTime, existing);
    }
  }

  return [...byTime.values()].sort((a, b) => parseLocalTime(a.localTime) - parseLocalTime(b.localTime));
}

export function aggregateDurations(courtWindows, startLocalTime) {
  const durationCounts = new Map();
  let maxDurationMinutes = 0;
  const allDurations = new Set();

  for (const courtWindow of courtWindows) {
    for (const d of courtWindow.allowedDurations) allDurations.add(d);
    const courtMax = maxDurationForCourt(courtWindow, startLocalTime);
    maxDurationMinutes = Math.max(maxDurationMinutes, courtMax);
    for (const duration of courtWindow.allowedDurations) {
      if (!durationAllowedForCourtWindow(courtWindow, startLocalTime, duration)) continue;
      durationCounts.set(duration, (durationCounts.get(duration) ?? 0) + 1);
    }
  }

  const sorted = [...allDurations].sort((a, b) => a - b);
  const durations = sorted
    .filter((minutes) => durationCounts.has(minutes))
    .map((minutes) => ({
      minutes,
      courtsAvailableCount: durationCounts.get(minutes) ?? 0
    }));

  return { durations, maxDurationMinutes };
}

export function aggregateCourts(courtWindows, startLocalTime, durationMinutes, dateStr) {
  const rows = [];
  for (const courtWindow of courtWindows) {
    const { court, segmentsByStart } = courtWindow;
    if (!court.isActive) continue;
    if (!durationAllowedForCourtWindow(courtWindow, startLocalTime, durationMinutes)) continue;

    const rules = court.rules && typeof court.rules === "object" && !Array.isArray(court.rules)
      ? court.rules
      : {};
    const images = Array.isArray(rules.images) ? rules.images.map(String) : [];

    let indicativePriceMinor;
    if (court.pricingMode === "DURATION_TIER") {
      const startTimeIso = buildStartTimeIso(dateStr, startLocalTime);
      const tier = getIndicativeTierPriceMinorFromCourt(
        court,
        startTimeIso,
        durationMinutes
      );
      indicativePriceMinor = tier?.toString() ?? "0";
    } else {
      const segment = segmentsByStart.get(startLocalTime);
      indicativePriceMinor = segment?.template?.priceMinor != null
        ? segment.template.priceMinor.toString()
        : (court.basePriceMinor > 0n
          ? court.basePriceMinor.toString()
          : String(Math.round(Number(court.basePrice ?? 0) * 100)));
    }

    rows.push({
      id: court.id,
      name: court.name,
      surface: court.surface,
      isIndoor: court.isIndoor,
      privacyCurtainsAvailable: Boolean(court.privacyCurtainsAvailable),
      imageFileIds: images,
      indicativePriceMinor,
      currencyCode: court.currencyCode
    });
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

async function loadWindowContext(dateStr, clubId) {
  const { dayStart, dayEnd, dayOfWeek } = parseUtcDayBounds(dateStr);
  const courtWhere = { isActive: true, ...(clubId ? { clubId } : {}) };

  const courts = await prisma.court.findMany({
    where: courtWhere,
    orderBy: { name: "asc" },
    include: {
      rateBands: {
        where: { isActive: true },
        include: { tiers: true }
      }
    }
  });
  const courtIds = courts.map((court) => court.id);
  if (courtIds.length === 0) {
    return {
      dateStr,
      dayOfWeek,
      courts: [],
      courtWindows: [],
      timezone: DEFAULT_CLUB_TIMEZONE,
      leadMinutes: 0,
      leadTimeCutoff: null
    };
  }

  const settings = clubId
    ? await prisma.clubSettings.findUnique({ where: { clubId } })
    : null;
  const timezone = resolveSlotTimezone(settings?.timezone);
  const leadMinutes = leadTimeMinutesFromPolicy(settings, null);
  const leadTimeCutoff = new Date(Date.now() + leadMinutes * 60_000);

  const [templates, blocks, bookings, tournamentMatches] = await Promise.all([
    prisma.courtSlotTemplate.findMany({
      where: { courtId: { in: courtIds }, dayOfWeek, isActive: true }
    }),
    prisma.slotBlock.findMany({
      where: {
        courtId: { in: courtIds },
        blockDate: { gte: dayStart, lt: dayEnd },
        releasedAt: null
      }
    }),
    prisma.booking.findMany({
      where: {
        courtId: { in: courtIds },
        status: { in: ["CONFIRMED", "COMPLETED"] },
        startTime: { lt: dayEnd },
        endTime: { gt: dayStart }
      }
    }),
    tournamentReservations({courtIds,startTime:dayStart,endTime:dayEnd})
  ]);

  const blockedTemplateIds = new Set(
    blocks.filter((block) => block.slotTemplateId).map((block) => block.slotTemplateId)
  );
  const blockedCourtIds = new Set(
    blocks.filter((block) => !block.slotTemplateId).map((block) => block.courtId)
  );

  const courtWindows = courts.map((court) => {
    const courtTemplates = templates.filter((template) => template.courtId === court.id);
    const courtBookings = [...bookings,...tournamentMatches].filter((booking) => booking.courtId === court.id);
    const segmentsByStart = buildCourtSegmentMap({
      dateStr,
      templates: courtTemplates,
      blockedTemplateIds,
      blockedCourtIds,
      bookings: courtBookings
    });
    const allowedDurations =
      court.pricingMode === "DURATION_TIER"
        ? listAllowedDurationsFromCourt(court)
        : LEGACY_DURATION_STEPS;
    return {
      dateStr,
      court,
      rateBands: court.rateBands,
      allowedDurations,
      segmentsByStart
    };
  });

  return {
    dateStr,
    dayOfWeek,
    courts,
    courtWindows,
    timezone,
    leadMinutes,
    leadTimeCutoff
  };
}

function formatDateIdFromUtcDate(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addUtcDays(dateStr, offsetDays) {
  const { dayStart } = parseUtcDayBounds(dateStr);
  const next = new Date(dayStart);
  next.setUTCDate(next.getUTCDate() + offsetDays);
  return formatDateIdFromUtcDate(next);
}

export function countDaySlotFill(courtWindows) {
  let totalSlots = 0;
  let bookedSlots = 0;
  for (const { segmentsByStart } of courtWindows) {
    for (const segment of segmentsByStart.values()) {
      totalSlots += 1;
      if (segment.isBooked) bookedSlots += 1;
    }
  }
  const fillPercent = totalSlots > 0 ? Math.round((bookedSlots / totalSlots) * 100) : 0;
  return { totalSlots, bookedSlots, fillPercent };
}

export async function getDayFillMetrics({
  from,
  days = 10,
  clubId = process.env.DEFAULT_CLUB_ID ?? null
}) {
  const windowDays = Math.min(Math.max(Number(days) || 10, 1), 31);
  const metrics = [];
  for (let offset = 0; offset < windowDays; offset += 1) {
    const date = addUtcDays(from, offset);
    const context = await loadWindowContext(date, clubId);
    const counts = countDaySlotFill(context.courtWindows);
    metrics.push({ date, ...counts });
  }
  return {
    from,
    days: windowDays,
    metrics
  };
}

export async function getBookingWindowOptions({
  date,
  startTime,
  durationMinutes,
  clubId = process.env.DEFAULT_CLUB_ID ?? null
}) {
  const context = await loadWindowContext(date, clubId);
  const resolvedClubId = resolveClubIdFromCourts(context.courts, clubId);
  const base = {
    date,
    timezone: context.timezone
  };

  if (!startTime) {
    const startTimes = aggregateStartTimes(date, context.courtWindows, {
      timezone: context.timezone,
      leadMinutes: context.leadMinutes,
      leadTimeCutoff: context.leadTimeCutoff
    });
    const slotsPayload = startTimes
      .filter((slot) => slot.startTimeIso)
      .map((slot) => ({
        id: slot.localTime,
        startTimeIso: slot.startTimeIso,
        courtIds: courtsAvailableAtSlot(context.courtWindows, slot.localTime)
      }));
    let offerHints = { slotsWithOffers: [], courtsWithOffers: [] };
    if (slotsPayload.length > 0 && resolvedClubId) {
      offerHints = await computeOfferHints({
        clubId: resolvedClubId,
        slots: slotsPayload,
        courtIds: context.courts.map((c) => c.id)
      });
    }
    return { ...base, startTimes, ...offerHints };
  }

  if (parseLocalTime(startTime) % 30 !== 0) {
    throw HttpError.badRequest("startTime must align to a 30-minute slot", "INVALID_START_TIME");
  }

  if (durationMinutes == null) {
    const { durations, maxDurationMinutes } = aggregateDurations(context.courtWindows, startTime);
    if (durations.length === 0) {
      throw HttpError.badRequest("No durations available for the selected start time", "NO_DURATIONS");
    }
    return {
      ...base,
      startTime,
      durations,
      maxDurationMinutes
    };
  }

  const allowedSet = new Set(
    context.courtWindows.flatMap((w) => w.allowedDurations)
  );
  if (
    !allowedSet.has(durationMinutes) ||
    durationMinutes < MIN_DURATION ||
    durationMinutes > MAX_DURATION
  ) {
    throw HttpError.badRequest("Invalid durationMinutes", "INVALID_DURATION");
  }

  const courts = aggregateCourts(
    context.courtWindows,
    startTime,
    durationMinutes,
    date
  );
  if (courts.length === 0) {
    throw HttpError.badRequest("No courts available for the selected configuration", "NO_COURTS");
  }

  let offerHints = { slotsWithOffers: [], courtsWithOffers: [] };
  if (resolvedClubId) {
    const startTimeIso = buildStartTimeIso(date, startTime);
    offerHints = await computeOfferHints({
      clubId: resolvedClubId,
      slots: [{ id: startTime, startTimeIso }],
      courtIds: courts.map((court) => court.id)
    });
  }

  return {
    ...base,
    startTime,
    durationMinutes,
    courts,
    ...offerHints
  };
}
