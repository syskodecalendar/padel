import { prisma } from "../../db.js";
import { clubDateKey, resolveClubTimezone } from "./timezoneReport.js";
import { PAYMENT_RECOGNIZED, PAYMENT_REFUND_STATUSES, BOOKING_STATUS } from "./reportMetrics.js";

/** Fire-and-forget projection refresh for one or more booking/payment dates. */
export function scheduleDailyMetricsRefresh(clubId, ...dates) {
  if (!clubId) return;
  const unique = [
    ...new Set(
      dates
        .filter(Boolean)
        .map((d) => new Date(d).getTime())
        .filter((t) => !Number.isNaN(t))
    )
  ];
  if (!unique.length) return;

  setImmediate(async () => {
    try {
      const timezone = await resolveClubTimezone(clubId);
      for (const t of unique) {
        await refreshDailyMetricsForDate(clubId, new Date(t), timezone);
      }
      const { invalidateReportDashboardCache } = await import("./reportDashboardCache.js");
      invalidateReportDashboardCache(clubId);
    } catch (err) {
      console.warn("[reports] daily metrics refresh failed:", err?.message ?? err);
    }
  });
}

function paymentInDay(p, dayStart, dayEnd) {
  const d = p.paidAt ?? p.createdAt;
  return d >= dayStart && d <= dayEnd;
}

export async function refreshDailyMetricsForDate(clubId, date, timezone) {
  const key = clubDateKey(date, timezone);
  const dayStart = new Date(`${key}T00:00:00.000Z`);
  const dayEnd = new Date(`${key}T23:59:59.999Z`);
  const where = {
    clubId: clubId ?? undefined,
    startTime: { gte: dayStart, lte: dayEnd }
  };

  const bookings = await prisma.booking.groupBy({
    by: ["status"],
    where,
    _count: { _all: true }
  });

  const counts = { confirmed: 0, cancelled: 0, completed: 0, noShow: 0 };
  for (const row of bookings) {
    const n = row._count._all;
    if (row.status === "CONFIRMED") counts.confirmed += n;
    else if (row.status === BOOKING_STATUS.CANCELLED) counts.cancelled += n;
    else if (row.status === "COMPLETED") counts.completed += n;
    else if (row.status === "NO_SHOW") counts.noShow += n;
  }

  await prisma.dailyBookingMetrics.upsert({
    where: { clubId_metricDate: { clubId: clubId ?? null, metricDate: dayStart } },
    create: {
      clubId,
      metricDate: dayStart,
      confirmedCount: counts.confirmed,
      cancelledCount: counts.cancelled,
      completedCount: counts.completed,
      noShowCount: counts.noShow
    },
    update: {
      confirmedCount: counts.confirmed,
      cancelledCount: counts.cancelled,
      completedCount: counts.completed,
      noShowCount: counts.noShow
    }
  });

  const payments = await prisma.payment.findMany({
    where: {
      clubId: clubId ?? undefined,
      OR: [
        { paidAt: { gte: dayStart, lte: dayEnd } },
        { paidAt: null, createdAt: { gte: dayStart, lte: dayEnd } }
      ]
    },
    select: { status: true, amountMinor: true, paidAt: true, createdAt: true }
  });

  let grossMinor = 0n;
  let refundMinor = 0n;
  for (const p of payments) {
    if (!paymentInDay(p, dayStart, dayEnd)) continue;
    const amt = BigInt(p.amountMinor ?? 0);
    if (p.status === PAYMENT_RECOGNIZED) grossMinor += amt;
    else if (PAYMENT_REFUND_STATUSES.includes(p.status)) refundMinor += amt;
  }

  const discountAgg = await prisma.booking.aggregate({
    where: { ...where, status: { not: BOOKING_STATUS.CANCELLED } },
    _sum: { discountMinor: true }
  });
  const discountMinor = BigInt(discountAgg._sum.discountMinor ?? 0);
  const netMinor = grossMinor - refundMinor;

  await prisma.dailyRevenueMetrics.upsert({
    where: { clubId_metricDate: { clubId: clubId ?? null, metricDate: dayStart } },
    create: { clubId, metricDate: dayStart, grossMinor, refundMinor, discountMinor, netMinor },
    update: { grossMinor, refundMinor, discountMinor, netMinor }
  });
}
