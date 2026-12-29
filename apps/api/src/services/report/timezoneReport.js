import { prisma } from "../../db.js";

const DEFAULT_TZ = "Asia/Bahrain";

export async function resolveClubTimezone(clubId) {
  if (!clubId) return DEFAULT_TZ;
  const settings = await prisma.clubSettings.findUnique({
    where: { clubId },
    select: { timezone: true }
  });
  if (settings?.timezone) return settings.timezone;
  const club = await prisma.club.findUnique({
    where: { id: clubId },
    select: { timezone: true }
  });
  return club?.timezone ?? DEFAULT_TZ;
}

/** YYYY-MM-DD in club-local calendar (approx via UTC offset for Bahrain fixed +3). */
export function clubDateKey(date, timezone = DEFAULT_TZ) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function startOfClubDay(dateKey, timezone = DEFAULT_TZ) {
  try {
    const probe = new Date(`${dateKey}T12:00:00Z`);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      hour12: false
    }).formatToParts(probe);
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
    const offsetHours = 12 - hour;
    return new Date(`${dateKey}T00:00:00.000Z`).getTime() - offsetHours * 3600000;
  } catch {
    return new Date(`${dateKey}T00:00:00.000Z`).getTime();
  }
}

export function todayRangeInClub(clubId, timezone) {
  const todayKey = clubDateKey(new Date(), timezone);
  const start = new Date(startOfClubDay(todayKey, timezone));
  const end = new Date(start.getTime() + 24 * 3600000 - 1);
  return { todayKey, start, end };
}

export function monthToDateRange(year, month, timezone = DEFAULT_TZ) {
  const fromKey = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const toKey = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return {
    from: new Date(startOfClubDay(fromKey, timezone)),
    to: new Date(startOfClubDay(toKey, timezone) + 24 * 3600000 - 1)
  };
}
