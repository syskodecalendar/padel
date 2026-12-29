import { buildBookingWhere } from "./reportFilter.js";

export const BOOKING_STATUS = {
  CONFIRMED: "CONFIRMED",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
  NO_SHOW: "NO_SHOW"
};

export const ACTIVE_BOOKING_STATUSES = [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED];
export const OPERATIONAL_BOOKING_EXCLUDE = { not: BOOKING_STATUS.CANCELLED };

export const PAYMENT_RECOGNIZED = "CONFIRMED";
export const PAYMENT_REFUND_STATUSES = ["REFUNDED", "CANCELLED"];

export function minorToNumber(v) {
  return Number(BigInt(v ?? 0)) / 100;
}

/** Payment date for revenue bucketing: paidAt preferred, else createdAt */
export function paymentRevenueDate(payment) {
  return payment.paidAt ?? payment.createdAt;
}

/**
 * Recognized revenue where: CONFIRMED payment in paidAt range.
 * Cancelled bookings still count if payment remains CONFIRMED (until refunded).
 */
export function buildRecognizedPaymentWhere(filter, clubId) {
  const where = { status: PAYMENT_RECOGNIZED };
  if (clubId) where.clubId = clubId;
  if (filter.paymentMethod?.length) where.method = { in: filter.paymentMethod };
  if (filter.courtIds?.length) {
    where.booking = { courtId: { in: filter.courtIds } };
  }
  if (filter.from || filter.to) {
    where.paidAt = {
      ...(filter.from ? { gte: filter.from } : {}),
      ...(filter.to ? { lte: filter.to } : {})
    };
  }
  return where;
}

export function buildRefundedPaymentWhere(filter, clubId) {
  const where = { status: { in: PAYMENT_REFUND_STATUSES } };
  if (clubId) where.clubId = clubId;
  if (filter.courtIds?.length) {
    where.booking = { courtId: { in: filter.courtIds } };
  }
  if (filter.from || filter.to) {
    where.updatedAt = {
      ...(filter.from ? { gte: filter.from } : {}),
      ...(filter.to ? { lte: filter.to } : {})
    };
  }
  return where;
}

/** Booking where for operational metrics (excludes cancelled unless user filters status). */
export function buildOperationalBookingWhere(filter, clubId) {
  const base = buildBookingWhere(filter, clubId);
  if (!filter.bookingStatus?.length) {
    return { ...base, status: OPERATIONAL_BOOKING_EXCLUDE };
  }
  return base;
}

export function buildCancelledBookingWhere(filter, clubId) {
  const base = buildBookingWhere(
    { ...filter, bookingStatus: [BOOKING_STATUS.CANCELLED] },
    clubId
  );
  return { ...base, status: BOOKING_STATUS.CANCELLED };
}

/**
 * Aggregate payment rows into recognized / refunded totals and breakdowns.
 * Only CONFIRMED amounts go into revenue buckets.
 */
export function aggregatePaymentAmounts(payments) {
  let grossMinor = 0n;
  let refundMinor = 0n;
  const byMethod = {};
  const byCourt = {};
  const byDay = {};

  for (const p of payments) {
    const amt = BigInt(p.amountMinor ?? 0);
    const method = p.method ?? "ONLINE";
    const courtId = p.booking?.courtId ?? "unknown";
    const dayKey = paymentRevenueDate(p);

    if (p.status === PAYMENT_RECOGNIZED) {
      grossMinor += amt;
      byMethod[method] = (byMethod[method] ?? 0n) + amt;
      byCourt[courtId] = (byCourt[courtId] ?? 0n) + amt;
      if (dayKey) {
        const d = typeof dayKey === "string" ? dayKey.slice(0, 10) : dayKey.toISOString().slice(0, 10);
        byDay[d] = (byDay[d] ?? 0n) + amt;
      }
    }
    if (PAYMENT_REFUND_STATUSES.includes(p.status)) {
      refundMinor += amt;
    }
  }

  return {
    grossMinor,
    refundMinor,
    netMinor: grossMinor - refundMinor,
    byMethod: Object.fromEntries(
      Object.entries(byMethod).map(([k, v]) => [k, minorToNumber(v)])
    ),
    byCourt: Object.fromEntries(
      Object.entries(byCourt).map(([k, v]) => [k, minorToNumber(v)])
    ),
    byDay: Object.fromEntries(
      Object.entries(byDay)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, v]) => [date, minorToNumber(v)])
    )
  };
}

/** Sum cancelled booking value by court (informational, not revenue). */
export function aggregateCancelledByCourt(bookings) {
  const byCourt = {};
  const countByCourt = {};
  for (const b of bookings) {
    const courtId = b.courtId ?? "unknown";
    const minor = BigInt(b.totalMinor ?? 0);
    byCourt[courtId] = (byCourt[courtId] ?? 0n) + minor;
    countByCourt[courtId] = (countByCourt[courtId] ?? 0) + 1;
  }
  return {
    valueByCourt: Object.fromEntries(
      Object.entries(byCourt).map(([k, v]) => [k, minorToNumber(v)])
    ),
    countByCourt
  };
}

export function statusCountsFromGroup(groups) {
  const counts = Object.fromEntries(groups.map((g) => [g.status, g._count._all]));
  const confirmed = counts[BOOKING_STATUS.CONFIRMED] ?? 0;
  const completed = counts[BOOKING_STATUS.COMPLETED] ?? 0;
  const cancelled = counts[BOOKING_STATUS.CANCELLED] ?? 0;
  const noShow = counts[BOOKING_STATUS.NO_SHOW] ?? 0;
  const operational = confirmed + completed + noShow;
  return { confirmed, completed, cancelled, noShow, operational, counts };
}
