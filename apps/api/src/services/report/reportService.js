import { prisma } from "../../db.js";
import { resolvePaymentCustomerName } from "../paymentDisplayService.js";
import { buildBookingWhere, buildPaymentWhere, parseSort } from "./reportFilter.js";
import { clubDateKey, resolveClubTimezone, todayRangeInClub, monthToDateRange } from "./timezoneReport.js";
import {
  minorToNumber,
  BOOKING_STATUS,
  ACTIVE_BOOKING_STATUSES,
  OPERATIONAL_BOOKING_EXCLUDE,
  PAYMENT_RECOGNIZED,
  PAYMENT_REFUND_STATUSES,
  buildRecognizedPaymentWhere,
  buildRefundedPaymentWhere,
  buildOperationalBookingWhere,
  buildCancelledBookingWhere,
  aggregatePaymentAmounts,
  aggregateCancelledByCourt,
  statusCountsFromGroup,
} from "./reportMetrics.js";

function hourBucket(iso) {
  const d = new Date(iso);
  return d.getUTCHours();
}

export async function getReportDashboard(clubId, filter = {}) {
  const timezone = await resolveClubTimezone(clubId);
  const { start: todayStart, end: todayEnd } = todayRangeInClub(clubId, timezone);
  const now = new Date();
  const mtd = monthToDateRange(now.getUTCFullYear(), now.getUTCMonth() + 1, timezone);

  const clubFilter = clubId ?? undefined;

  const [
    todayBookings,
    todayPayments,
    mtdPayments,
    totalCustomers,
    pendingRefunds,
    failedPayments,
    todayCancelledBookings,
    cancelledValueMtdAgg,
    refundedMtdAgg,
    courts,
    templates,
    todayConfirmed,
    peakRows
  ] = await Promise.all([
    prisma.booking.count({
      where: { clubId: clubFilter, startTime: { gte: todayStart, lte: todayEnd }, status: { not: "CANCELLED" } }
    }),
    prisma.payment.aggregate({
      where: {
        clubId: clubFilter,
        status: "CONFIRMED",
        paidAt: { gte: todayStart, lte: todayEnd }
      },
      _sum: { amountMinor: true }
    }),
    prisma.payment.aggregate({
      where: {
        clubId: clubFilter,
        status: "CONFIRMED",
        paidAt: { gte: mtd.from, lte: mtd.to }
      },
      _sum: { amountMinor: true }
    }),
    prisma.user.count({
      where: { clubId: clubFilter, role: "MEMBER" }
    }),
    prisma.payment.count({
      where: { clubId: clubFilter, status: { in: ["REFUNDED", "CANCELLED"] }, updatedAt: { gte: todayStart } }
    }),
    prisma.payment.count({
      where: { clubId: clubFilter, status: "FAILED", createdAt: { gte: mtd.from } }
    }),
    prisma.booking.count({
      where: {
        clubId: clubFilter,
        startTime: { gte: todayStart, lte: todayEnd },
        status: BOOKING_STATUS.CANCELLED
      }
    }),
    prisma.booking.aggregate({
      where: {
        clubId: clubFilter,
        startTime: { gte: mtd.from, lte: mtd.to },
        status: BOOKING_STATUS.CANCELLED
      },
      _sum: { totalMinor: true }
    }),
    prisma.payment.aggregate({
      where: {
        clubId: clubFilter,
        status: { in: PAYMENT_REFUND_STATUSES },
        updatedAt: { gte: mtd.from, lte: mtd.to }
      },
      _sum: { amountMinor: true }
    }),
    prisma.court.findMany({
      where: { clubId: clubFilter, isActive: true },
      select: { id: true, name: true }
    }),
    prisma.courtSlotTemplate.count({
      where: { court: { clubId: clubFilter, isActive: true }, isActive: true }
    }),
    prisma.booking.count({
      where: {
        clubId: clubFilter,
        startTime: { gte: todayStart, lte: todayEnd },
        status: "CONFIRMED"
      }
    }),
    prisma.booking.findMany({
      where: {
        clubId: clubFilter,
        startTime: { gte: mtd.from, lte: mtd.to },
        status: { in: ["CONFIRMED", "COMPLETED"] }
      },
      select: { startTime: true, courtId: true }
    })
  ]);

  const utilizationPercent = templates > 0 ? Number(((todayConfirmed / templates) * 100).toFixed(1)) : 0;
  const availableSlotsToday = Math.max(0, templates - todayConfirmed);

  const hourCounts = {};
  const courtCounts = {};
  for (const b of peakRows) {
    const h = hourBucket(b.startTime);
    hourCounts[h] = (hourCounts[h] ?? 0) + 1;
    courtCounts[b.courtId] = (courtCounts[b.courtId] ?? 0) + 1;
  }

  let peakHour = 0;
  let peakCount = 0;
  for (const [h, c] of Object.entries(hourCounts)) {
    if (c > peakCount) {
      peakCount = c;
      peakHour = Number(h);
    }
  }

  let topCourtId = courts[0]?.id ?? null;
  let topCourtCount = 0;
  for (const [cid, c] of Object.entries(courtCounts)) {
    if (c > topCourtCount) {
      topCourtCount = c;
      topCourtId = cid;
    }
  }
  const topCourt = courts.find((c) => c.id === topCourtId);

  let periodBookings = null;
  let periodRevenue = null;
  if (filter.from && filter.to) {
    periodBookings = await prisma.booking.count({
      where: {
        clubId: clubId ?? undefined,
        startTime: { gte: filter.from, lte: filter.to },
        status: { not: "CANCELLED" }
      }
    });
    const periodPay = await prisma.payment.aggregate({
      where: {
        clubId: clubId ?? undefined,
        status: "CONFIRMED",
        paidAt: { gte: filter.from, lte: filter.to }
      },
      _sum: { amountMinor: true }
    });
    periodRevenue = minorToNumber(periodPay._sum.amountMinor);
  }

  return {
    timezone,
    todayRevenue: minorToNumber(todayPayments._sum.amountMinor),
    todayBookings,
    todayCancelledBookings,
    cancelledBookingValueMtd: minorToNumber(cancelledValueMtdAgg._sum.totalMinor),
    refundedRevenueMtd: minorToNumber(refundedMtdAgg._sum.amountMinor),
    availableSlotsToday,
    utilizationPercent,
    monthlyRevenue: minorToNumber(mtdPayments._sum.amountMinor),
    totalCustomers,
    pendingRefunds,
    failedPayments,
    peakHour,
    peakHourLabel: `${peakHour}:00`,
    topCourt: topCourt ? { id: topCourt.id, name: topCourt.name, bookings: topCourtCount } : null,
    periodFrom: filter.fromStr ?? null,
    periodTo: filter.toStr ?? null,
    periodBookings,
    periodRevenue
  };
}

export async function getBookingsReport(clubId, filter) {
  const where = buildBookingWhere(filter, clubId);
  const orderBy = parseSort(filter.sort, ["startTime", "createdAt", "totalAmount"]);

  const [total, items, statusGroups, allInRange] = await Promise.all([
    prisma.booking.count({ where }),
    prisma.booking.findMany({
      where,
      orderBy,
      skip: filter.skip,
      take: filter.take,
      include: { court: true, user: true, payment: true }
    }),
    prisma.booking.groupBy({ by: ["status"], where, _count: { _all: true } }),
    prisma.booking.findMany({
      where,
      select: { startTime: true, userId: true, status: true }
    })
  ]);

  const { confirmed, completed, cancelled, noShow, operational, counts: statusCounts } =
    statusCountsFromGroup(statusGroups);

  const byDay = {};
  const byDayCancelled = {};
  for (const b of allInRange) {
    const key = clubDateKey(b.startTime);
    if (b.status === BOOKING_STATUS.CANCELLED) {
      byDayCancelled[key] = (byDayCancelled[key] ?? 0) + 1;
    } else {
      byDay[key] = (byDay[key] ?? 0) + 1;
    }
  }
  const allDays = [...new Set([...Object.keys(byDay), ...Object.keys(byDayCancelled)])].sort();
  const dailyTrend = allDays.map((date) => ({
    date,
    confirmed: byDay[date] ?? 0,
    cancelled: byDayCancelled[date] ?? 0,
    count: (byDay[date] ?? 0) + (byDayCancelled[date] ?? 0)
  }));

  const hourCounts = {};
  for (const b of allInRange) {
    if (b.status === BOOKING_STATUS.CANCELLED) continue;
    const h = hourBucket(b.startTime);
    hourCounts[h] = (hourCounts[h] ?? 0) + 1;
  }
  const peakHours = Object.entries(hourCounts)
    .map(([hour, count]) => ({ hour: Number(hour), count }))
    .sort((a, b) => b.count - a.count);

  const userCounts = {};
  for (const b of allInRange) {
    if (b.status === BOOKING_STATUS.CANCELLED) continue;
    userCounts[b.userId] = (userCounts[b.userId] ?? 0) + 1;
  }
  const repeatCustomers = Object.values(userCounts).filter((c) => c > 1).length;
  const uniqueCustomers = Object.keys(userCounts).length;
  const repeatRate = uniqueCustomers > 0 ? Number(((repeatCustomers / uniqueCustomers) * 100).toFixed(1)) : 0;

  const now = new Date();
  const upcoming = await prisma.booking.count({
    where: { ...where, status: BOOKING_STATUS.CONFIRMED, startTime: { gt: now } }
  });

  const operationalDays = dailyTrend.filter((d) => d.confirmed > 0).length || dailyTrend.length;

  return {
    kpis: {
      totalBookings: total,
      operationalBookings: operational,
      confirmedBookings: confirmed,
      cancelledBookings: cancelled,
      completedBookings: completed,
      noShowBookings: noShow,
      statusCounts,
      avgPerDay: operationalDays ? Number((operational / operationalDays).toFixed(1)) : 0,
      repeatCustomerRate: repeatRate,
      upcoming
    },
    dailyTrend,
    peakHours,
    items: items.map(mapBookingRow),
    pagination: { page: filter.page, pageSize: filter.pageSize, total }
  };
}

function mapBookingRow(b) {
  return {
    id: b.id,
    courtName: b.court?.name,
    memberName: b.user?.fullName,
    email: b.user?.email,
    startTime: b.startTime,
    endTime: b.endTime,
    status: b.status,
    paymentStatus: b.paymentStatus,
    totalAmount: b.totalAmount,
    customerSource: b.customerSource,
    createdByUserId: b.createdByUserId
  };
}

export async function getRevenueReport(clubId, filter) {
  const paymentWhere = buildPaymentWhere(filter, clubId);

  const [payments, cancelledBookings, cancelledAgg, cancelledCount] = await Promise.all([
    prisma.payment.findMany({
      where: paymentWhere,
      select: {
        status: true,
        amountMinor: true,
        method: true,
        paidAt: true,
        createdAt: true,
        booking: { select: { courtId: true, discountMinor: true, startTime: true } }
      }
    }),
    prisma.booking.findMany({
      where: buildCancelledBookingWhere(filter, clubId),
      select: { courtId: true, totalMinor: true }
    }),
    prisma.booking.aggregate({
      where: buildCancelledBookingWhere(filter, clubId),
      _sum: { totalMinor: true }
    }),
    prisma.booking.count({ where: buildCancelledBookingWhere(filter, clubId) })
  ]);

  const agg = aggregatePaymentAmounts(payments);
  const cancelledByCourt = aggregateCancelledByCourt(cancelledBookings);

  const bookingDiscount = await prisma.booking.aggregate({
    where: { ...buildOperationalBookingWhere(filter, clubId) },
    _sum: { discountMinor: true }
  });
  const discountMinor = BigInt(bookingDiscount._sum.discountMinor ?? 0);

  const courts = await prisma.court.findMany({
    where: { clubId: clubId ?? undefined },
    select: { id: true, name: true }
  });
  const courtRevenue = courts.map((c) => ({
    courtId: c.id,
    courtName: c.name,
    recognizedRevenue: agg.byCourt[c.id] ?? 0,
    revenue: agg.byCourt[c.id] ?? 0,
    cancelledValue: cancelledByCourt.valueByCourt[c.id] ?? 0,
    cancelledCount: cancelledByCourt.countByCourt[c.id] ?? 0
  }));

  return {
    kpis: {
      grossRevenue: minorToNumber(agg.grossMinor),
      netRevenue: minorToNumber(agg.netMinor),
      refundAmount: minorToNumber(agg.refundMinor),
      discountAmount: minorToNumber(discountMinor),
      cancelledBookingValue: minorToNumber(cancelledAgg._sum.totalMinor),
      cancelledBookingsCount: cancelledCount
    },
    dailyTrend: Object.entries(agg.byDay)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, revenue]) => ({ date, revenue })),
    byMethod: Object.entries(agg.byMethod).map(([method, revenue]) => ({ method, revenue })),
    courtRevenue
  };
}

export async function getPaymentsReport(clubId, filter) {
  const where = buildPaymentWhere(filter, clubId);
  const [statusGroups, methodGroups, items, total] = await Promise.all([
    prisma.payment.groupBy({ by: ["status"], where, _count: { _all: true }, _sum: { amountMinor: true } }),
    prisma.payment.groupBy({ by: ["method"], where, _count: { _all: true }, _sum: { amountMinor: true } }),
    prisma.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: filter.skip,
      take: filter.take,
      include: { user: true, booking: { include: { user: true, court: true } } }
    }),
    prisma.payment.count({ where })
  ]);

  return {
    statusBreakdown: statusGroups.map((g) => ({
      status: g.status,
      count: g._count._all,
      amount: minorToNumber(g._sum.amountMinor)
    })),
    methodBreakdown: methodGroups.map((g) => ({
      method: g.method ?? "ONLINE",
      count: g._count._all,
      amount: minorToNumber(g._sum.amountMinor)
    })),
    items: items.map((p) => ({
      id: p.id,
      bookingId: p.bookingId,
      status: p.status,
      method: p.method,
      amount: minorToNumber(p.amountMinor),
      customerName: resolvePaymentCustomerName(p),
      courtName: p.booking?.court?.name,
      createdAt: p.createdAt,
      paidAt: p.paidAt
    })),
    pagination: { page: filter.page, pageSize: filter.pageSize, total }
  };
}

export async function getUtilizationReport(clubId, filter) {
  const courts = await prisma.court.findMany({
    where: {
      clubId: clubId ?? undefined,
      isActive: true,
      ...(filter.courtIds.length ? { id: { in: filter.courtIds } } : {})
    },
    include: { slotTemplates: { where: { isActive: true } } }
  });

  const bookingWhere = buildBookingWhere(
    { ...filter, bookingStatus: ACTIVE_BOOKING_STATUSES },
    clubId
  );
  const cancelledWhere = buildCancelledBookingWhere(filter, clubId);

  const [bookings, cancelledBookings] = await Promise.all([
    prisma.booking.findMany({
      where: bookingWhere,
      select: { courtId: true, startTime: true, durationMinutes: true }
    }),
    prisma.booking.findMany({
      where: cancelledWhere,
      select: { courtId: true }
    })
  ]);

  const cancelledCountByCourt = {};
  for (const b of cancelledBookings) {
    cancelledCountByCourt[b.courtId] = (cancelledCountByCourt[b.courtId] ?? 0) + 1;
  }

  const perCourt = courts.map((court) => {
    const slotCount = court.slotTemplates.length || 1;
    const courtBookings = bookings.filter((b) => b.courtId === court.id);
    const bookedSlots = courtBookings.length;
    const occupancy = Number(((bookedSlots / (slotCount * 7)) * 100).toFixed(1));
    return {
      courtId: court.id,
      courtName: court.name,
      slotTemplates: slotCount,
      bookings: bookedSlots,
      cancelledBookings: cancelledCountByCourt[court.id] ?? 0,
      occupancyPercent: Math.min(100, occupancy)
    };
  });

  perCourt.sort((a, b) => b.occupancyPercent - a.occupancyPercent);

  const heatmap = {};
  for (const b of bookings) {
    const day = new Date(b.startTime).getUTCDay();
    const hour = hourBucket(b.startTime);
    const key = `${day}-${hour}`;
    heatmap[key] = (heatmap[key] ?? 0) + 1;
  }

  const heatmapRows = Object.entries(heatmap).map(([key, count]) => {
    const [dayOfWeek, hour] = key.split("-").map(Number);
    return { dayOfWeek, hour, count };
  });

  return {
    courts: perCourt,
    mostBooked: perCourt[0] ?? null,
    leastBooked: perCourt[perCourt.length - 1] ?? null,
    heatmap: heatmapRows,
    averageOccupancy:
      perCourt.length > 0
        ? Number((perCourt.reduce((s, c) => s + c.occupancyPercent, 0) / perCourt.length).toFixed(1))
        : 0
  };
}

export async function getCustomersReport(clubId, filter) {
  const since30 = new Date(Date.now() - 30 * 86400000);

  const paymentWhere = buildRecognizedPaymentWhere(filter, clubId);

  const [totalMembers, newMembers, recognizedPayments, bookingActivity] = await Promise.all([
    prisma.user.count({ where: { clubId: clubId ?? undefined, role: "MEMBER" } }),
    prisma.user.count({
      where: { clubId: clubId ?? undefined, role: "MEMBER", createdAt: { gte: filter.from ?? since30 } }
    }),
    prisma.payment.findMany({
      where: paymentWhere,
      select: {
        amountMinor: true,
        booking: {
          select: {
            userId: true,
            startTime: true,
            status: true,
            user: { select: { fullName: true, email: true, createdAt: true, customerSource: true } }
          }
        }
      }
    }),
    prisma.booking.findMany({
      where: {
        ...buildOperationalBookingWhere(filter, clubId),
        status: { in: ACTIVE_BOOKING_STATUSES }
      },
      select: { userId: true, startTime: true }
    })
  ]);

  const byUser = {};
  for (const p of recognizedPayments) {
    const b = p.booking;
    if (!b?.userId) continue;
    if (!byUser[b.userId]) {
      byUser[b.userId] = {
        userId: b.userId,
        name: b.user?.fullName,
        email: b.user?.email,
        customerSource: b.user?.customerSource,
        bookings: 0,
        spendMinor: 0n,
        lastActive: b.startTime
      };
    }
    const row = byUser[b.userId];
    row.spendMinor += BigInt(p.amountMinor ?? 0);
    if (b.startTime > row.lastActive) row.lastActive = b.startTime;
  }

  const bookingCountByUser = {};
  for (const b of bookingActivity) {
    bookingCountByUser[b.userId] = (bookingCountByUser[b.userId] ?? 0) + 1;
    if (!byUser[b.userId]) {
      byUser[b.userId] = {
        userId: b.userId,
        name: null,
        email: null,
        customerSource: null,
        bookings: 0,
        spendMinor: 0n,
        lastActive: b.startTime
      };
    }
  }
  for (const [userId, count] of Object.entries(bookingCountByUser)) {
    if (byUser[userId]) byUser[userId].bookings = count;
  }

  const customers = Object.values(byUser).map((c) => ({
    ...c,
    spend: minorToNumber(c.spendMinor),
    avgSpend: c.bookings > 0 ? minorToNumber(c.spendMinor) / c.bookings : minorToNumber(c.spendMinor)
  }));

  customers.sort((a, b) => b.spend - a.spend);

  const activeUserIds = new Set(
    bookingActivity.filter((b) => b.startTime >= since30).map((b) => b.userId)
  );

  return {
    kpis: {
      totalRegistered: totalMembers,
      newUsers: newMembers,
      activeUsers: activeUserIds.size,
      inactiveUsers: Math.max(0, totalMembers - activeUserIds.size)
    },
    topCustomers: customers.slice(0, filter.take),
    items: customers.slice(filter.skip, filter.skip + filter.take),
    pagination: { page: filter.page, pageSize: filter.pageSize, total: customers.length }
  };
}

export async function getMembershipsReport(clubId, _filter) {
  const now = new Date();
  const [active, expired, plans] = await Promise.all([
    prisma.membership.count({ where: { user: { clubId: clubId ?? undefined }, expiresAt: { gte: now } } }),
    prisma.membership.count({ where: { user: { clubId: clubId ?? undefined }, expiresAt: { lt: now } } }),
    prisma.membershipPlan.findMany({ where: { isActive: true }, include: { memberships: true } })
  ]);

  const planRows = plans.map((p) => ({
    planId: p.id,
    name: p.name,
    activeCount: p.memberships.filter((m) => m.expiresAt >= now).length,
    revenue: p.amount * p.memberships.length
  }));

  return {
    kpis: { activeMemberships: active, expiredMemberships: expired, planCount: plans.length },
    plans: planRows
  };
}

export async function getOffersReport(clubId, filter) {
  const bookingWhere = { ...buildOperationalBookingWhere(filter, clubId), offerId: { not: null } };

  const [byOffer, recentBookings, offerCatalog, totals] = await Promise.all([
    prisma.booking.groupBy({
      by: ["offerId"],
      where: bookingWhere,
      _count: { _all: true },
      _sum: { discountMinor: true, totalMinor: true }
    }),
    prisma.booking.findMany({
      where: bookingWhere,
      orderBy: { createdAt: "desc" },
      take: filter.take ?? 50,
      select: {
        id: true,
        startTime: true,
        totalAmount: true,
        discountMinor: true,
        paymentStatus: true,
        status: true,
        offerId: true,
        user: { select: { fullName: true } },
        court: { select: { name: true } },
        offer: { select: { title: true } }
      }
    }),
    prisma.offer.findMany({
      where: { clubId: clubId ?? undefined },
      select: {
        id: true,
        title: true,
        status: true,
        discountType: true,
        activeFromDate: true,
        activeToDate: true
      },
      orderBy: [{ status: "asc" }, { title: "asc" }]
    }),
    prisma.booking.aggregate({
      where: bookingWhere,
      _count: { _all: true },
      _sum: { discountMinor: true, totalMinor: true }
    })
  ]);

  const usageByOfferId = new Map(
    byOffer.map((row) => [
      row.offerId,
      {
        bookings: row._count._all,
        discountGiven: minorToNumber(row._sum.discountMinor),
        revenue: minorToNumber(row._sum.totalMinor)
      }
    ])
  );

  const offerUsage = offerCatalog.map((offer) => {
    const usage = usageByOfferId.get(offer.id);
    return {
      offerId: offer.id,
      title: offer.title,
      status: offer.status,
      discountType: offer.discountType,
      activeFrom: offer.activeFromDate,
      activeTo: offer.activeToDate,
      bookings: usage?.bookings ?? 0,
      discountGiven: usage?.discountGiven ?? 0,
      revenue: usage?.revenue ?? 0
    };
  }).sort((a, b) => b.bookings - a.bookings || a.title.localeCompare(b.title));

  return {
    kpis: {
      totalRedemptions: totals._count._all,
      totalDiscountGiven: minorToNumber(totals._sum.discountMinor),
      attributedRevenue: minorToNumber(totals._sum.totalMinor),
      offersUsed: byOffer.length,
      activeOffers: offerCatalog.filter((o) => o.status === "ACTIVE").length
    },
    offerUsage,
    recentRedemptions: recentBookings.map((booking) => ({
      bookingId: booking.id,
      offerTitle: booking.offer?.title ?? "—",
      customerName: booking.user?.fullName ?? "—",
      courtName: booking.court?.name ?? "—",
      date: booking.startTime,
      discount: minorToNumber(booking.discountMinor),
      totalAmount: booking.totalAmount,
      paymentStatus: booking.paymentStatus,
      bookingStatus: booking.status
    }))
  };
}

export async function getMarketingReport(clubId, filter) {
  const bookingWhere = buildOperationalBookingWhere(filter, clubId);
  const [bySource, byOffer, abandonCount] = await Promise.all([
    prisma.booking.groupBy({
      by: ["customerSource"],
      where: bookingWhere,
      _count: { _all: true },
      _sum: { discountMinor: true, totalMinor: true }
    }),
    prisma.booking.groupBy({
      by: ["offerId"],
      where: { ...bookingWhere, offerId: { not: null } },
      _count: { _all: true },
      _sum: { discountMinor: true }
    }),
    prisma.bookingAbandonment.count({
      where: {
        clubId: clubId ?? undefined,
        ...(filter.from || filter.to
          ? { createdAt: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lte: filter.to } : {}) } }
          : {})
      }
    })
  ]);

  const offers = await prisma.offer.findMany({
    where: { clubId: clubId ?? undefined },
    select: { id: true, title: true }
  });
  const offerMap = Object.fromEntries(offers.map((o) => [o.id, o.title]));

  return {
    kpis: { abandonedBookings: abandonCount },
    customerSources: bySource.map((r) => ({
      source: r.customerSource ?? "OTHER",
      bookings: r._count._all,
      discount: minorToNumber(r._sum.discountMinor)
    })),
    offerPerformance: byOffer.map((r) => ({
      offerId: r.offerId,
      title: offerMap[r.offerId] ?? r.offerId,
      bookings: r._count._all,
      discount: minorToNumber(r._sum.discountMinor)
    }))
  };
}

export async function getOperationsReport(clubId, filter) {
  const bookingWhere = buildBookingWhere(filter, clubId);

  const [summary, blocks, addons] = await Promise.all([
    prisma.booking.groupBy({
      by: ["status"],
      where: bookingWhere,
      _count: { _all: true }
    }),
    prisma.slotBlock.findMany({
      where: {
        clubId: clubId ?? undefined,
        ...(filter.from || filter.to
          ? { blockDate: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lte: filter.to } : {}) } }
          : {})
      },
      include: { court: true },
      orderBy: { blockDate: "desc" },
      take: filter.take
    }),
    prisma.bookingAddon.groupBy({
      by: ["equipmentId", "fulfillmentType"],
      where: { booking: bookingWhere },
      _sum: { quantity: true }
    })
  ]);

  const equipment = await prisma.equipment.findMany({
    where: { clubId: clubId ?? undefined },
    select: { id: true, name: true }
  });
  const eqMap = Object.fromEntries(equipment.map((e) => [e.id, e.name]));
  const statusSummary = statusCountsFromGroup(summary);
  const rentalAddons = addons.filter((a) => (a.fulfillmentType ?? "RENT") !== "SALE");
  const saleAddons = addons.filter((a) => a.fulfillmentType === "SALE");

  return {
    kpis: {
      confirmedBookings: statusSummary.confirmed,
      cancelledBookings: statusSummary.cancelled,
      completedBookings: statusSummary.completed,
      noShowBookings: statusSummary.noShow,
      operationalBookings: statusSummary.operational
    },
    dailySummary: summary.map((s) => ({ status: s.status, count: s._count._all })),
    slotBlocks: blocks.map((b) => ({
      id: b.id,
      courtName: b.court?.name,
      blockDate: b.blockDate,
      reason: b.reason
    })),
    equipmentRentals: rentalAddons.map((a) => ({
      equipmentId: a.equipmentId,
      name: eqMap[a.equipmentId] ?? a.equipmentId,
      quantity: a._sum.quantity ?? 0
    })),
    equipmentSales: saleAddons.map((a) => ({
      equipmentId: a.equipmentId,
      name: eqMap[a.equipmentId] ?? a.equipmentId,
      packs: a._sum.quantity ?? 0
    }))
  };
}

export async function getStaffActivityReport(clubId, filter) {
  const bookingWhere = buildBookingWhere(filter, clubId);
  const [manualBookings, auditRows, total] = await Promise.all([
    prisma.booking.count({
      where: { ...bookingWhere, createdByUserId: { not: null } }
    }),
    prisma.auditLog.findMany({
      where: {
        clubId: clubId ?? undefined,
        ...(filter.from || filter.to
          ? { createdAt: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lte: filter.to } : {}) } }
          : {})
      },
      orderBy: { createdAt: "desc" },
      skip: filter.skip,
      take: filter.take,
      include: { user: { select: { fullName: true, email: true, role: true } } }
    }),
    prisma.auditLog.count({
      where: {
        clubId: clubId ?? undefined,
        ...(filter.from || filter.to
          ? { createdAt: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lte: filter.to } : {}) } }
          : {})
      }
    })
  ]);

  return {
    kpis: { manualBookingsCreated: manualBookings },
    items: auditRows.map((a) => ({
      id: a.id,
      user: a.user?.fullName,
      role: a.user?.role,
      action: a.action,
      entityType: a.entityType,
      entityId: a.entityId,
      payload: a.payload,
      createdAt: a.createdAt
    })),
    pagination: { page: filter.page, pageSize: filter.pageSize, total }
  };
}

export async function getAuditReport(clubId, filter) {
  return getStaffActivityReport(clubId, filter);
}

export async function getCourtReportData(clubId, courtId, filter) {
  const f = { ...filter, courtIds: [courtId] };
  const [bookings, revenue, utilization] = await Promise.all([
    getBookingsReport(clubId, f),
    getRevenueReport(clubId, f),
    getUtilizationReport(clubId, f)
  ]);
  const court = await prisma.court.findUnique({ where: { id: courtId }, select: { id: true, name: true } });
  return { court, bookings, revenue, utilization };
}
