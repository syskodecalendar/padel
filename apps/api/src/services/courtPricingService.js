import { prisma } from "../db.js";
import { HttpError } from "../errors/httpError.js";
import { resolveClubCurrencyCode } from "./clubCurrencyService.js";
import { syncCourtSchedule } from "./courtScheduleSyncService.js";

function localClockFromStartTime(startTime) {
  const date = new Date(startTime);
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return { dayOfWeek: date.getUTCDay(), hhmm: `${hours}:${minutes}` };
}

export const DEFAULT_DURATION_MINUTES = [60, 90, 120];

export const DEFAULT_CLIENT_BANDS = [
  {
    label: "Day",
    startLocalTime: "10:00",
    endLocalTime: "15:00",
    sortOrder: 0,
    tiers: [
      { durationMinutes: 60, priceMinor: 1300 },
      { durationMinutes: 90, priceMinor: 1700 },
      { durationMinutes: 120, priceMinor: 2500 }
    ]
  },
  {
    label: "Evening",
    startLocalTime: "15:00",
    endLocalTime: "00:00",
    sortOrder: 1,
    tiers: [
      { durationMinutes: 60, priceMinor: 1600 },
      { durationMinutes: 90, priceMinor: 2000 },
      { durationMinutes: 120, priceMinor: 2800 }
    ]
  }
];

export function parseLocalTime(value) {
  const [hours, minutes] = String(value ?? "").split(":").map(Number);
  return (Number.isNaN(hours) ? 0 : hours) * 60 + (Number.isNaN(minutes) ? 0 : minutes);
}

export function bandEndMinutes(endLocalTime) {
  if (endLocalTime === "00:00") return 24 * 60;
  return parseLocalTime(endLocalTime);
}

export function bandContainsStart(band, hhmm) {
  const start = parseLocalTime(band.startLocalTime);
  const end = bandEndMinutes(band.endLocalTime);
  const mins = parseLocalTime(hhmm);
  return mins >= start && mins < end;
}

export function bookingFitsBand(band, hhmm, durationMinutes) {
  const start = parseLocalTime(hhmm);
  const end = start + durationMinutes;
  const bandStart = parseLocalTime(band.startLocalTime);
  const bandEnd = bandEndMinutes(band.endLocalTime);
  return start >= bandStart && end <= bandEnd;
}

export function validateBandsNoOverlap(bands) {
  const active = bands.filter((b) => b.isActive !== false);
  for (let i = 0; i < active.length; i += 1) {
    const aStart = parseLocalTime(active[i].startLocalTime);
    const aEnd = bandEndMinutes(active[i].endLocalTime);
    if (aEnd <= aStart && active[i].endLocalTime !== "00:00") {
      throw HttpError.badRequest(
        `Band "${active[i].label}" has invalid time range`,
        "INVALID_RATE_BAND"
      );
    }
    for (let j = i + 1; j < active.length; j += 1) {
      const bStart = parseLocalTime(active[j].startLocalTime);
      const bEnd = bandEndMinutes(active[j].endLocalTime);
      if (aStart < bEnd && bStart < aEnd) {
        throw HttpError.badRequest(
          `Rate bands "${active[i].label}" and "${active[j].label}" overlap`,
          "RATE_BAND_OVERLAP"
        );
      }
    }
  }
}

function serializeTier(tier) {
  return {
    id: tier.id,
    durationMinutes: tier.durationMinutes,
    priceMinor: tier.priceMinor.toString(),
    currencyCode: tier.currencyCode
  };
}

function serializeBand(band) {
  return {
    id: band.id,
    label: band.label,
    startLocalTime: band.startLocalTime,
    endLocalTime: band.endLocalTime,
    sortOrder: band.sortOrder,
    isActive: band.isActive,
    tiers: (band.tiers ?? []).map(serializeTier)
  };
}

export function getOperationalWindowFromBands(bands) {
  const active = bands.filter((b) => b.isActive !== false);
  if (active.length === 0) {
    return { openHour: 10, closeHour: 24 };
  }
  let minStart = 24 * 60;
  let maxEnd = 0;
  for (const band of active) {
    minStart = Math.min(minStart, parseLocalTime(band.startLocalTime));
    maxEnd = Math.max(maxEnd, bandEndMinutes(band.endLocalTime));
  }
  return {
    openMinutes: minStart,
    closeMinutes: maxEnd,
    openHour: Math.floor(minStart / 60),
    closeHour: Math.ceil(maxEnd / 60)
  };
}

export function getSlotStartsFromBands(bands) {
  const active = bands.filter((b) => b.isActive !== false);
  const startsSet = new Set();
  for (const band of active) {
    const bandStart = parseLocalTime(band.startLocalTime);
    const bandEnd = bandEndMinutes(band.endLocalTime);
    for (let mins = bandStart; mins + 30 <= bandEnd; mins += 30) {
      startsSet.add(formatMinutes(mins));
    }
  }
  return [...startsSet].sort((a, b) => parseLocalTime(a) - parseLocalTime(b));
}

export function buildSchedulePayloadFromBands(bands, blockedByStart = new Map()) {
  const starts = getSlotStartsFromBands(bands);

  const slotRow = (startTime) => {
    const endMins = parseLocalTime(startTime) + 30;
    const endTime = formatMinutes(endMins);
    return { startTime, endTime };
  };

  const slots = starts.flatMap((startTime) => {
    const { endTime } = slotRow(startTime);
    return Array.from({ length: 7 }, (_u, dayOfWeek) => ({
      dayOfWeek,
      startTime,
      endTime,
      isPeak: false,
      capacity: 4
    }));
  });

  const templates = starts.flatMap((startTime) => {
    const { endTime } = slotRow(startTime);
    const isBlocked = blockedByStart.get(startTime) ?? false;
    return Array.from({ length: 7 }, (_u, dayOfWeek) => ({
      dayOfWeek,
      startLocalTime: startTime,
      endLocalTime: endTime,
      priceMinor: 0,
      isBlockedDefault: isBlocked,
      blockReasonDefault: isBlocked ? "Unavailable" : null,
      isActive: !isBlocked
    }));
  });

  return { slots, templates };
}

function formatMinutes(mins) {
  const normalized = mins >= 24 * 60 ? 24 * 60 : mins;
  if (normalized >= 24 * 60) return "00:00";
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

export async function getCourtPricing(courtId) {
  const court = await prisma.court.findUnique({
    where: { id: courtId },
    include: {
      rateBands: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { startLocalTime: "asc" }],
        include: { tiers: { orderBy: { durationMinutes: "asc" } } }
      }
    }
  });
  if (!court) return null;

  const allowed =
    Array.isArray(court.allowedDurationMinutes) && court.allowedDurationMinutes.length > 0
      ? court.allowedDurationMinutes
      : DEFAULT_DURATION_MINUTES;

  return {
    courtId: court.id,
    pricingMode: court.pricingMode,
    currencyCode: court.currencyCode,
    allowedDurationMinutes: allowed,
    bands: court.rateBands.map(serializeBand)
  };
}

export async function putCourtPricing(courtId, payload, { syncSchedule = true, blockedByStart } = {}) {
  const court = await prisma.court.findUnique({ where: { id: courtId } });
  if (!court) return null;

  const bands = payload.bands ?? [];
  validateBandsNoOverlap(bands);

  const currencyCode = court.currencyCode ?? await resolveClubCurrencyCode(court.clubId);
  const allowedDurationMinutes =
    payload.allowedDurationMinutes?.length > 0
      ? payload.allowedDurationMinutes
      : DEFAULT_DURATION_MINUTES;

  for (const band of bands) {
    if (!band.tiers?.length) {
      throw HttpError.badRequest(
        `Band "${band.label}" requires at least one duration tier`,
        "INVALID_RATE_BAND"
      );
    }
    for (const tier of band.tiers) {
      if (!allowedDurationMinutes.includes(tier.durationMinutes)) {
        throw HttpError.badRequest(
          `Duration ${tier.durationMinutes} is not in allowed duration list`,
          "INVALID_DURATION_TIER"
        );
      }
      if (tier.durationMinutes % 30 !== 0) {
        throw HttpError.badRequest(
          "Duration tiers must be multiples of 30 minutes",
          "INVALID_DURATION_TIER"
        );
      }
      if (Number(tier.priceMinor) <= 0) {
        throw HttpError.badRequest("Tier price must be positive", "INVALID_DURATION_TIER");
      }
    }
  }

  const minTierMinor = bands.flatMap((b) => b.tiers).reduce(
    (min, t) => Math.min(min, Number(t.priceMinor)),
    Number.MAX_SAFE_INTEGER
  );
  const basePriceMinor = BigInt(minTierMinor === Number.MAX_SAFE_INTEGER ? 0 : minTierMinor);

  await prisma.$transaction(async (tx) => {
    await tx.courtRateTier.deleteMany({ where: { band: { courtId } } });
    await tx.courtRateBand.deleteMany({ where: { courtId } });

    for (const [index, band] of bands.entries()) {
      const created = await tx.courtRateBand.create({
        data: {
          courtId,
          label: band.label,
          startLocalTime: band.startLocalTime,
          endLocalTime: band.endLocalTime,
          sortOrder: band.sortOrder ?? index,
          isActive: band.isActive ?? true
        }
      });
      for (const tier of band.tiers) {
        await tx.courtRateTier.create({
          data: {
            bandId: created.id,
            durationMinutes: tier.durationMinutes,
            priceMinor: BigInt(Math.round(Number(tier.priceMinor))),
            currencyCode: tier.currencyCode ?? currencyCode
          }
        });
      }
    }

    await tx.court.update({
      where: { id: courtId },
      data: {
        pricingMode: "DURATION_TIER",
        allowedDurationMinutes,
        basePriceMinor,
        basePrice: Number(basePriceMinor) / 100
      }
    });
  });

  if (syncSchedule) {
    const schedulePayload = buildSchedulePayloadFromBands(bands, blockedByStart);
    await syncCourtSchedule(courtId, schedulePayload);
  }

  return getCourtPricing(courtId);
}

export async function seedDefaultCourtPricing(courtId, { syncSchedule = true } = {}) {
  return putCourtPricing(
    courtId,
    { bands: DEFAULT_CLIENT_BANDS, allowedDurationMinutes: DEFAULT_DURATION_MINUTES },
    { syncSchedule }
  );
}

export async function listAllowedDurations(courtId) {
  const court = await prisma.court.findUnique({
    where: { id: courtId },
    select: {
      pricingMode: true,
      allowedDurationMinutes: true,
      rateBands: { where: { isActive: true }, include: { tiers: true } }
    }
  });
  if (!court) return DEFAULT_DURATION_MINUTES;
  return listAllowedDurationsFromCourt(court);
}

/** In-memory durations when court (with rateBands) is already loaded. */
export function listAllowedDurationsFromCourt(court) {
  if (!court) return DEFAULT_DURATION_MINUTES;
  if (court.pricingMode === "HOURLY_LEGACY") {
    return [60, 90, 120, 150, 180];
  }
  if (Array.isArray(court.allowedDurationMinutes) && court.allowedDurationMinutes.length > 0) {
    return [...court.allowedDurationMinutes].sort((a, b) => a - b);
  }
  const tiers = (court.rateBands ?? [])
    .filter((b) => b.isActive !== false)
    .flatMap((b) => b.tiers ?? [])
    .map((t) => t.durationMinutes);
  const unique = [...new Set(tiers)].sort((a, b) => a - b);
  return unique.length > 0 ? unique : DEFAULT_DURATION_MINUTES;
}

/** Resolve tier price from preloaded court — no DB. */
export function resolveCourtPriceMinorFromCourt(court, startTime, durationMinutes) {
  if (!court || court.pricingMode === "HOURLY_LEGACY") return null;
  if (!startTime) return null;

  const { hhmm } = localClockFromStartTime(startTime);
  const band = (court.rateBands ?? []).find((b) => b.isActive !== false && bandContainsStart(b, hhmm));
  if (!band?.tiers?.length) return null;

  const tier = band.tiers.find((t) => t.durationMinutes === durationMinutes);
  if (!tier) return null;

  return {
    priceMinor: tier.priceMinor,
    currencyCode: tier.currencyCode ?? court.currencyCode,
    bandLabel: band.label,
    bandId: band.id
  };
}

export function getIndicativeTierPriceMinorFromCourt(court, startTime, durationMinutes) {
  if (durationMinutes != null) {
    const resolved = resolveCourtPriceMinorFromCourt(court, startTime, durationMinutes);
    return resolved?.priceMinor ?? null;
  }
  if (!court?.rateBands?.length || !startTime) return null;
  const { hhmm } = localClockFromStartTime(startTime);
  const band = court.rateBands.find((b) => b.isActive !== false && bandContainsStart(b, hhmm));
  if (!band?.tiers?.length) return null;
  const sorted = [...band.tiers].sort((a, b) => Number(a.priceMinor - b.priceMinor));
  return sorted[0]?.priceMinor ?? null;
}

export async function resolveCourtPriceMinor({ courtId, startTime, durationMinutes }) {
  const court = await prisma.court.findUnique({
    where: { id: courtId },
    include: {
      rateBands: {
        where: { isActive: true },
        include: { tiers: true }
      }
    }
  });
  if (!court) return null;

  if (court.pricingMode === "HOURLY_LEGACY") {
    return null;
  }

  if (!startTime) {
    throw HttpError.badRequest("startTime is required for duration-tier pricing", "INVALID_START_TIME");
  }

  const { hhmm } = localClockFromStartTime(startTime);
  const band = court.rateBands.find((b) => bandContainsStart(b, hhmm));
  if (!band) {
    throw HttpError.badRequest(
      "No rate band applies to this start time",
      "NO_RATE_BAND"
    );
  }

  if (!bookingFitsBand(band, hhmm, durationMinutes)) {
    throw HttpError.badRequest(
      "Booking duration extends beyond the rate band closing time",
      "DURATION_EXCEEDS_BAND"
    );
  }

  const tier = band.tiers.find((t) => t.durationMinutes === durationMinutes);
  if (!tier) {
    throw HttpError.badRequest(
      `Duration ${durationMinutes} minutes is not priced for this time band`,
      "INVALID_DURATION_TIER"
    );
  }

  return {
    priceMinor: tier.priceMinor,
    currencyCode: tier.currencyCode ?? court.currencyCode,
    bandLabel: band.label,
    bandId: band.id
  };
}

export async function getIndicativeTierPriceMinor({ courtId, startTime, durationMinutes, court: preloadedCourt }) {
  if (preloadedCourt) {
    return getIndicativeTierPriceMinorFromCourt(preloadedCourt, startTime, durationMinutes);
  }
  if (durationMinutes != null) {
    const resolved = await resolveCourtPriceMinor({ courtId, startTime, durationMinutes });
    return resolved?.priceMinor ?? null;
  }

  const court = await prisma.court.findUnique({
    where: { id: courtId },
    include: {
      rateBands: {
        where: { isActive: true },
        include: { tiers: { orderBy: { priceMinor: "asc" } } }
      }
    }
  });
  if (!court?.rateBands?.length || !startTime) return null;

  const { hhmm } = localClockFromStartTime(startTime);
  const band = court.rateBands.find((b) => bandContainsStart(b, hhmm));
  if (!band?.tiers?.length) return null;
  return band.tiers[0].priceMinor;
}
