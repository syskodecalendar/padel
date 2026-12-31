import { createRouter } from "../createRouter.js";
import {
  bookingAdminCancelSchema,
  bookingCreateSchema,
  bookingPatchSchema,
  bookingDayFillQuerySchema,
  bookingQuoteSchema,
  bookingWindowQuerySchema,
  bookingAbandonSchema
} from "@padel/shared-types";
import { prisma } from "../db.js";
import { processPayment } from "../services/paymentService.js";
import { sendBookingCancelledEmail } from "../services/emailTemplates.js";
import { selectBookingEmailSender, getAvailablePaymentProviders } from "../payments/services/paymentOrchestrator.js";
import { generateTrackId } from "../payments/repositories/paymentRepository.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { ensureNoOverlap, releaseUnpaidBooking } from "../services/bookingService.js";
import { buildCheckoutDraft } from "../services/checkoutMaterializationService.js";
import { assertBookingSlotAllowed } from "../services/slotAvailabilityService.js";
import { writeAuditLog } from "../services/auditService.js";
import { scheduleDailyMetricsRefresh } from "../services/report/dailyMetricsService.js";
import { getIdempotentResponse, storeIdempotentResponse } from "../services/idempotencyService.js";
import { enqueueOutboxEvent } from "../services/outboxService.js";
import { notifyClubAdminsOfBookingEvent } from "../services/notificationService.js";
import {
  assertBookingLeadTime,
  assertBookingsOpenForClub,
  getClubSettingsForCourt
} from "../services/bookingPolicyService.js";
import {
  clearBookingAddons,
  computeQuoteMinor,
  persistBookingAddons
} from "../services/bookingPricingService.js";
import { getBookingWindowOptions, getDayFillMetrics } from "../services/bookingWindowService.js";
import { allocateBookingId } from "../services/bookingReferenceService.js";
import { HttpError } from "../errors/httpError.js";
import { runSideEffect } from "../utils/sideEffects.js";
import { sendGuestEmailOnAdminPaymentConfirmation } from "../services/bookingPaymentEmailService.js";
import { resolvePublicClubId } from "../services/aboutFacilityService.js";

import { findCourtRewardBooking, cancelCourtRewardBooking } from "../services/growth/loyaltyService.js";

const router = createRouter();

const bookingInclude = {
  court: true,
  user: true,
  payment: true,
  addonItems: true
};

function ensureClubAccess(req, resourceClubId) {
  if (req.user?.role === "CLUB_ADMIN") return true;
  if (!req.user?.clubId || !resourceClubId) return true;
  return req.user.clubId === resourceClubId;
}

async function resolveBookingUser(req, input) {
  if (req.user?.role === "CLUB_ADMIN" && input.memberId) {
    const member = await prisma.user.findUnique({
      where: { id: input.memberId },
      include: { memberProfile: true, guestProfile: true }
    });
    if (!member || member.role !== "MEMBER") {
      throw HttpError.badRequest("Member not found", "MEMBER_NOT_FOUND");
    }
    return member;
  }
  if (req.user) return req.user;
  const clubId = await resolvePublicClubId();
  return prisma.user.upsert({
    where: { email: input.playerEmail },
    update: { fullName: input.playerName },
    create: {
      email: input.playerEmail,
      fullName: input.playerName,
      role: input.memberId ? "MEMBER" : "GUEST",
      clubId,
      guestProfile: input.memberId ? undefined : { create: { emailVerified: input.guestVerified } }
    }
  });
}

router.get("/", requireAuth, async (req, res) => {
  const where = req.user.role === "CLUB_ADMIN"
    ? (req.query.status ? { status: req.query.status } : undefined)
    : {
        userId: req.user.id,
        ...(req.query.status ? { status: req.query.status } : {})
      };
  const bookings = await prisma.booking.findMany({
    where,
    include: bookingInclude,
    orderBy: { startTime: "desc" }
  });
  res.json(bookings);
});

router.get("/availability", async (req, res) => {
  const dateParam = req.query.date ?? req.query.dateId;
  const date = new Date(dateParam);
  if (Number.isNaN(date.getTime())) return res.status(400).json({ error: "Invalid date" });
  const dayOfWeek = date.getUTCDay();
  const dayStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayEnd = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1));

  const [templates, slots, blocks] = await Promise.all([
    prisma.courtSlotTemplate.findMany({ where: { dayOfWeek, isActive: true } }),
    prisma.courtSlot.findMany({ where: { dayOfWeek }, include: { court: true } }),
    prisma.slotBlock.findMany({
      where: { blockDate: { gte: dayStart, lt: dayEnd }, releasedAt: null },
      include: { slotTemplate: true }
    })
  ]);

  const blockedTemplateIds = new Set(
    blocks.filter((b) => b.slotTemplateId).map((b) => b.slotTemplateId)
  );
  const blockedCourtIds = new Set(
    blocks.filter((b) => !b.slotTemplateId).map((b) => b.courtId)
  );

  const templatePayload = templates.map((template) => ({
    ...template,
    slotTemplateId: template.id,
    startTime: template.startLocalTime,
    endTime: template.endLocalTime,
    state: blockedTemplateIds.has(template.id) || blockedCourtIds.has(template.courtId)
      ? "blocked"
      : "available",
    reason: blockedTemplateIds.has(template.id) ? "SLOT_BLOCKED_BY_ADMIN" : null
  }));

  const legacyPayload = slots.map((slot) => ({
    ...slot,
    state: blockedCourtIds.has(slot.courtId) ? "blocked" : "available",
    reason: blockedCourtIds.has(slot.courtId) ? "SLOT_BLOCKED_BY_ADMIN" : null
  }));

  return res.json([...templatePayload, ...legacyPayload]);
});

router.get("/day-fill", async (req, res) => {
  const parsed = bookingDayFillQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const clubId = req.user?.clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
  const payload = await getDayFillMetrics({
    from: parsed.data.from,
    days: parsed.data.days,
    clubId
  });
  return res.json(payload);
});

router.get("/window-options", async (req, res) => {
  const parsed = bookingWindowQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const clubId = req.user?.clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
  const payload = await getBookingWindowOptions({
    ...parsed.data,
    clubId
  });
  return res.json(payload);
});

router.post("/quote", async (req, res) => {
  const parsed = bookingQuoteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  if (parsed.data.adminDiscountPercent != null && req.user?.role !== "CLUB_ADMIN") {
    return res.status(403).json({
      error: "Admin discount is only available to club admins",
      code: "ADMIN_DISCOUNT_FORBIDDEN"
    });
  }

  const quote = await computeQuoteMinor({
    ...parsed.data,
    adminDiscountPercent: req.user?.role === "CLUB_ADMIN"
      ? parsed.data.adminDiscountPercent
      : undefined,
    excludeBookingId: parsed.data.excludeBookingId
  });
  if (!quote) return res.status(404).json({ error: "Court not found" });
  if (quote.addonIssues?.length) {
    return res.status(409).json({
      error: "Add-on stock validation failed",
      code: "ADDON_STOCK_UNAVAILABLE",
      addonIssues: quote.addonIssues,
      addonLines: quote.addonLines
    });
  }
  res.json({
    currencyCode: quote.currencyCode,
    subtotalMinor: quote.subtotalMinor.toString(),
    addonMinor: quote.addonMinor.toString(),
    discountMinor: quote.discountMinor.toString(),
    totalMinor: quote.totalMinor.toString(),
    totalAmount: quote.totalAmount,
    addonLines: quote.addonLines,
    addonAvailability: quote.addonAvailability ?? [],
    appliedOffer: quote.appliedOffer ?? null,
    appliedAdminDiscountPercent: quote.appliedAdminDiscountPercent ?? null
  });
});

router.post("/abandon", async (req, res, next) => {
  try {
    const body = bookingAbandonSchema.parse(req.body ?? {});
    const court = body.courtId
      ? await prisma.court.findUnique({ where: { id: body.courtId }, select: { clubId: true } })
      : null;
    await prisma.bookingAbandonment.create({
      data: {
        clubId: court?.clubId ?? req.user?.clubId ?? null,
        sessionId: body.sessionId ?? null,
        email: body.email ?? null,
        courtId: body.courtId ?? null,
        startTime: body.startTime ? new Date(body.startTime) : null,
        lastStep: body.lastStep ?? null,
        payload: body.payload ?? undefined
      }
    });
    return res.status(201).json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  const booking = await prisma.booking.findUnique({
    where: { id: req.params.id },
    include: bookingInclude
  });
  if (!booking) return res.status(404).json({ error: "Booking not found" });
  if (req.user.role !== "CLUB_ADMIN" && booking.userId !== req.user.id) {
    return res.status(403).json({ error: "Forbidden" });
  }
  if (!ensureClubAccess(req, booking.clubId)) return res.status(403).json({ error: "Forbidden" });
  res.json(booking);
});

router.post("/", requireAuth, async (req, res) => {
  const parsed = bookingCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const isAdmin = req.user?.role === "CLUB_ADMIN";

  if (parsed.data.adminDiscountPercent != null && !isAdmin) {
    return res.status(403).json({
      error: "Admin discount is only available to club admins",
      code: "ADMIN_DISCOUNT_FORBIDDEN"
    });
  }

  const input = {
    ...parsed.data,
    ...(req.user && !isAdmin
      ? {
          playerName: parsed.data.playerName || req.user.fullName || "Member",
          playerEmail: parsed.data.playerEmail || req.user.email,
          memberId: req.user.role === "MEMBER" ? req.user.id : parsed.data.memberId ?? null
        }
      : {})
  };

  if (isAdmin && input.memberId) {
    const member = await prisma.user.findUnique({
      where: { id: input.memberId },
      select: { id: true, fullName: true, email: true, role: true }
    });
    if (!member || member.role !== "MEMBER") {
      return res.status(400).json({ error: "Member not found", code: "MEMBER_NOT_FOUND" });
    }
    input.playerName = input.playerName || member.fullName || "Member";
    input.playerEmail = input.playerEmail || member.email;
  }

  if (!input.playerName || String(input.playerName).trim().length < 2) {
    return res.status(400).json({ error: "playerName is required", code: "PLAYER_NAME_REQUIRED" });
  }
  if (!input.playerEmail) {
    return res.status(400).json({ error: "playerEmail is required", code: "PLAYER_EMAIL_REQUIRED" });
  }

  const idempotencyKey = req.header("x-idempotency-key");
  const operation = "booking:create";

  const startTime = new Date(input.startTime);
  const endTime = new Date(startTime.getTime() + input.durationMinutes * 60000);

  const user = await resolveBookingUser(req, input);

  const court = await prisma.court.findUniqueOrThrow({
    where: { id: input.courtId },
    include: { bookingRule: true }
  });
  const clubId = req.user?.clubId ?? court.clubId ?? null;
  if (idempotencyKey) {
    const prev = await getIdempotentResponse({ operation, key: idempotencyKey, clubId });
    if (prev?.responseJson) return res.status(prev.statusCode ?? 200).json(prev.responseJson);
  }

  await assertBookingsOpenForClub(court.clubId, { isAdmin });
  await assertBookingLeadTime({ court, bookingRule: court.bookingRule, startTime, isAdmin });

  const privacyCurtainsRequested = Boolean(input.privacyCurtainsRequested);
  if (privacyCurtainsRequested && !court.privacyCurtainsAvailable) {
    return res.status(400).json({
      error: "Privacy curtains are not available for this court",
      code: "PRIVACY_CURTAINS_UNAVAILABLE"
    });
  }

  const adminDiscountPercent = isAdmin ? input.adminDiscountPercent : undefined;
  const quote = await computeQuoteMinor({
    courtId: input.courtId,
    startTime,
    durationMinutes: input.durationMinutes,
    addonItems: input.addonItems ?? [],
    offerId: adminDiscountPercent != null ? undefined : (input.offerId ?? undefined),
    adminDiscountPercent
  });
  if (quote?.addonIssues?.length) {
    return res.status(409).json({
      error: "Add-on stock validation failed",
      code: "ADDON_STOCK_UNAVAILABLE",
      addonIssues: quote.addonIssues,
      addonLines: quote.addonLines
    });
  }
  let totalAmount = quote?.totalAmount ?? court.basePrice * (input.durationMinutes / 60);

  const rule = court.bookingRule;
  if (user.role === "GUEST" && rule) {
    const gp = await prisma.guestProfile.findUnique({ where: { userId: user.id } });
    if (!gp?.emailVerified) return res.status(403).json({ error: "Guest email must be verified" });
    const weekStart = new Date(startTime);
    weekStart.setUTCDate(startTime.getUTCDate() - startTime.getUTCDay());
    weekStart.setUTCHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 3600000);
    const guestBookings = await prisma.booking.count({
      where: {
        userId: user.id,
        status: "CONFIRMED",
        startTime: { gte: weekStart, lt: weekEnd }
      }
    });
    if (guestBookings >= rule.maxGuestBookingsPerWeek) {
      return res.status(403).json({ error: "Guest weekly booking limit reached" });
    }
    totalAmount *= rule.guestPriceMultiplier;
  }

  const bookingCurrency = quote?.currencyCode ?? court.currencyCode ?? "USD";
  const paymentMethod = input.paymentMethod ?? "ONLINE";
  const paymentIntent = await processPayment({
    amount: totalAmount,
    currency: bookingCurrency,
    bookingId: "pending",
    clubId: court.clubId,
    paymentMethod,
    onlinePaymentProvider: input.onlinePaymentProvider
  });
  const requiresPaymentCheckout = Boolean(paymentIntent.requiresCheckout);

  if (requiresPaymentCheckout) {
    await assertBookingSlotAllowed({ courtId: input.courtId, startTime, endTime });
    const checkoutDraft = buildCheckoutDraft({
      court,
      user,
      input,
      quote,
      totalAmount,
      startTime,
      endTime,
      reqUser: req.user
    });
    const paymentMethodLabel = paymentIntent.method ?? "ONLINE";
    const pendingPayment = await prisma.$transaction(async (tx) => {
      const trackId = paymentIntent.provider === "BENEFIT_GATEWAY"
        || paymentIntent.provider === "EAZY_GATEWAY"
        || paymentIntent.provider === "APPLE_PAY"
        ? (paymentIntent.trackId ?? generateTrackId("checkout"))
        : null;
      const row = await tx.payment.create({
        data: {
          clubId: court.clubId,
          userId: user.id,
          amount: totalAmount,
          amountMinor: quote?.totalMinor ?? BigInt(Math.round(totalAmount * 100)),
          currency: bookingCurrency,
          currencyCode: bookingCurrency,
          provider: paymentIntent.provider,
          providerRef: trackId ?? paymentIntent.providerRef,
          method: paymentMethodLabel,
          status: "PENDING",
          trackId,
          lifecycleStatus: paymentIntent.lifecycleStatus ?? "CREATED",
          gatewayMetadata: { checkoutDraft }
        }
      });
      const withReference = paymentIntent.provider === "BENEFIT_PAY"
        ? await tx.payment.update({
          where: { id: row.id },
          data: { referenceNumber: row.id }
        })
        : row;
      await tx.paymentEvent.create({
        data: { paymentId: withReference.id, eventType: "CREATED" }
      });
      return withReference;
    });

    const availableProviders = (await getAvailablePaymentProviders(court.clubId)).map((p) => p.id);
    const responsePayload = {
      id: null,
      bookingId: null,
      paymentId: pendingPayment.id,
      requiresPaymentRedirect: paymentIntent.requiresRedirect ?? false,
      requiresPaymentCheckout: true,
      paymentProvider: paymentIntent.provider,
      availableProviders,
      payment: {
        id: pendingPayment.id,
        trackId: pendingPayment.trackId,
        referenceNumber: pendingPayment.referenceNumber ?? pendingPayment.id,
        status: pendingPayment.status,
        method: pendingPayment.method,
        provider: pendingPayment.provider
      },
      checkoutDraft: {
        courtId: input.courtId,
        startTime: startTime.toISOString(),
        durationMinutes: input.durationMinutes,
        totalAmount
      }
    };

    await storeIdempotentResponse({
      operation,
      key: idempotencyKey,
      clubId,
      responseJson: responsePayload,
      statusCode: 201
    });

    return res.status(201).json(responsePayload);
  }

  await ensureNoOverlap({ courtId: input.courtId, startTime, endTime });
  await assertBookingSlotAllowed({ courtId: input.courtId, startTime, endTime });

  const payment = paymentIntent;
  const paymentMethodLabel = payment.method ?? "ONLINE";
  const totalMinor = quote?.totalMinor ?? BigInt(Math.round(totalAmount * 100));
  const isZeroTotalCash =
    paymentMethodLabel === "CASH_ON_ARRIVAL"
    && totalMinor === 0n;
  const bookingPaymentStatus = isZeroTotalCash ? "CONFIRMED" : payment.status;

  const booking = await prisma.$transaction(async (tx) => {
    const bookingId = await allocateBookingId(tx);
    const created = await tx.booking.create({
      data: {
        id: bookingId,
        clubId: court.clubId,
        courtId: input.courtId,
        userId: user.id,
        startTime,
        endTime,
        bookingDate: new Date(Date.UTC(startTime.getUTCFullYear(), startTime.getUTCMonth(), startTime.getUTCDate())),
        durationMinutes: input.durationMinutes,
        totalAmount,
        subtotalMinor: quote?.subtotalMinor ?? BigInt(Math.round(totalAmount * 100)),
        discountMinor: quote?.discountMinor ?? 0n,
        totalMinor,
        currencyCode: bookingCurrency,
        paymentStatus: bookingPaymentStatus,
        offerId: adminDiscountPercent != null
          ? null
          : (input.offerId ?? quote?.appliedOffer?.id ?? null),
        customerSource: input.customerSource ?? null,
        createdByUserId: req.user?.role === "CLUB_ADMIN" ? req.user.id : null,
        notes: input.notes ?? null,
        privacyCurtainsRequested
      },
      include: bookingInclude
    });
    await persistBookingAddons(tx, created.id, input.addonItems ?? [], input.durationMinutes, {
      startTime,
      endTime
    });
    await tx.bookingStatusEvent.create({
      data: {
        bookingId: created.id,
        status: created.status,
        actorUserId: req.user?.id ?? created.userId
      }
    });
    const createdPayment = await tx.payment.create({
      data: {
        bookingId: created.id,
        clubId: court.clubId,
        userId: user.id,
        amount: totalAmount,
        amountMinor: totalMinor,
        currency: bookingCurrency,
        currencyCode: bookingCurrency,
        provider: payment.provider,
        providerRef: payment.providerRef,
        method: paymentMethodLabel,
        status: bookingPaymentStatus,
        trackId: payment.trackId ?? null,
        merchantOrderId: created.id,
        lifecycleStatus: payment.lifecycleStatus ?? null
      }
    });
    if (payment.provider === "BENEFIT_PAY") {
      await tx.payment.update({
        where: { id: createdPayment.id },
        data: { referenceNumber: createdPayment.id }
      });
    }
    if (payment.lifecycleStatus === "CREATED") {
      await tx.paymentEvent.create({
        data: { paymentId: createdPayment.id, eventType: "CREATED" }
      });
    }
    return tx.booking.findUnique({
      where: { id: created.id },
      include: bookingInclude
    });
  });

  const availableProviders = (await getAvailablePaymentProviders(court.clubId)).map((p) => p.id);
  const responsePayload = {
    ...booking,
    requiresPaymentRedirect: payment.requiresRedirect ?? false,
    requiresPaymentCheckout: Boolean(payment.requiresCheckout),
    paymentProvider: payment.provider !== "MOCK" ? payment.provider : null,
    availableProviders,
    payment: booking.payment
      ? {
        id: booking.payment.id,
        trackId: booking.payment.trackId,
        referenceNumber: booking.payment.referenceNumber ?? booking.payment.id,
        status: booking.payment.status,
        method: booking.payment.method,
        provider: booking.payment.provider
      }
      : null
  };

  await storeIdempotentResponse({
    operation,
    key: idempotencyKey,
    clubId,
    responseJson: responsePayload,
    statusCode: 201
  });

  await writeAuditLog({
    userId: req.user?.id ?? booking.userId,
    clubId: booking.clubId,
    action: "CREATE",
    entityType: "Booking",
    entityId: booking.id,
    payload: {
      meta: {
        paymentMethod: paymentMethodLabel,
        ...(adminDiscountPercent != null ? { adminDiscountPercent } : {})
      }
    }
  });
  await enqueueOutboxEvent({
    aggregateType: "Booking",
    aggregateId: booking.id,
    eventType: "BOOKING_CREATED",
    payload: { bookingId: booking.id, userId: booking.userId },
    bookingId: booking.id
  });

  res.status(201).json(responsePayload);

  runSideEffect("booking-create-email", () => {
    const sender = selectBookingEmailSender({
      booking,
      userEmail: user.email,
      paymentMethod: paymentMethodLabel,
      paymentStatus: booking.paymentStatus,
      paymentProvider: payment.provider
    });
    return sender ?? Promise.resolve();
  });
  runSideEffect("booking-create-notify", () => notifyClubAdminsOfBookingEvent({
    booking,
    kind: "BOOKING_CREATED"
  }));
  scheduleDailyMetricsRefresh(booking.clubId, booking.startTime);
});

router.patch("/:id", requireAuth, async (req, res) => {
  const parsed = bookingPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const existing = await prisma.booking.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: "Booking not found" });
  if (req.user.role !== "CLUB_ADMIN" && existing.userId !== req.user.id) {
    return res.status(403).json({ error: "Forbidden" });
  }

  if(await findCourtRewardBooking(existing.id))return res.status(409).json({code:'POINTS_BOOKING_LOCKED',error:'This booking was purchased with loyalty points. Cancel through the club and redeem a new slot to change its time or price.'});
  const body = parsed.data;
  if (req.user.role !== "CLUB_ADMIN" && body.status && !["CONFIRMED"].includes(body.status)) {
    return res.status(403).json({ error: "Forbidden", code: "FORBIDDEN_STATUS_PATCH" });
  }
  if (body.paymentStatus !== undefined && req.user.role !== "CLUB_ADMIN") {
    return res.status(403).json({ error: "Forbidden", code: "FORBIDDEN_PAYMENT_STATUS_PATCH" });
  }
  if (body.privacyCurtainsRequested === true) {
    const patchCourt = await prisma.court.findUnique({
      where: { id: existing.courtId },
      select: { privacyCurtainsAvailable: true }
    });
    if (!patchCourt?.privacyCurtainsAvailable) {
      return res.status(400).json({
        error: "Privacy curtains are not available for this court",
        code: "PRIVACY_CURTAINS_UNAVAILABLE"
      });
    }
  }
  const nextStart = body.startTime ? new Date(body.startTime) : existing.startTime;
  const nextDuration = Number(body.durationMinutes ?? existing.durationMinutes);
  const nextEnd = new Date(nextStart.getTime() + nextDuration * 60000);
  await ensureNoOverlap({
    courtId: existing.courtId,
    startTime: nextStart,
    endTime: nextEnd,
    excludeBookingId: existing.id
  });
  await assertBookingSlotAllowed({
    courtId: existing.courtId,
    startTime: nextStart,
    endTime: nextEnd,
    excludeBookingId: existing.id
  });

  const addonItems = body.addonItems;
  const shouldRequote = Boolean(
    body.startTime || body.durationMinutes || addonItems !== undefined
  );
  const quote = shouldRequote
    ? await computeQuoteMinor({
      courtId: existing.courtId,
      startTime: nextStart,
      durationMinutes: nextDuration,
      excludeBookingId: existing.id,
      addonItems: addonItems ?? (await prisma.bookingAddon.findMany({
        where: { bookingId: existing.id },
        select: { equipmentId: true, quantity: true, fulfillmentType: true }
      }))
    })
    : null;
  if (quote?.addonIssues?.length) {
    return res.status(409).json({
      error: "Add-on stock validation failed",
      code: "ADDON_STOCK_UNAVAILABLE",
      addonIssues: quote.addonIssues,
      addonLines: quote.addonLines
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (addonItems !== undefined) {
      await clearBookingAddons(tx, existing.id);
      await persistBookingAddons(tx, existing.id, addonItems, nextDuration, {
        startTime: nextStart,
        endTime: nextEnd,
        excludeBookingId: existing.id
      });
    }

    if (body.paymentStatus !== undefined && body.paymentStatus !== existing.paymentStatus) {
      const payment = await tx.payment.findUnique({ where: { bookingId: existing.id } });
      if (payment) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: body.paymentStatus,
            paidAt: body.paymentStatus === "CONFIRMED" ? (payment.paidAt ?? new Date()) : null
          }
        });
        await tx.paymentStatusEvent.create({
          data: {
            paymentId: payment.id,
            status: body.paymentStatus,
            reason: "Updated by club admin via booking edit",
            actorUserId: req.user.id
          }
        });
      } else {
        const createdPayment = await tx.payment.create({
          data: {
            bookingId: existing.id,
            clubId: existing.clubId,
            userId: existing.userId,
            amount: existing.totalAmount,
            amountMinor: existing.totalMinor ?? BigInt(Math.round(existing.totalAmount * 100)),
            currency: existing.currencyCode ?? "BHD",
            currencyCode: existing.currencyCode ?? "BHD",
            method: body.paymentStatus === "CONFIRMED" ? "CASH" : "CASH_ON_ARRIVAL",
            status: body.paymentStatus,
            paidAt: body.paymentStatus === "CONFIRMED" ? new Date() : null
          }
        });
        await tx.paymentStatusEvent.create({
          data: {
            paymentId: createdPayment.id,
            status: body.paymentStatus,
            reason: "Recorded by club admin via booking edit",
            actorUserId: req.user.id
          }
        });
      }
    }

    return tx.booking.update({
      where: { id: existing.id },
      data: {
        startTime: nextStart,
        endTime: nextEnd,
        durationMinutes: nextDuration,
        status: body.status ?? existing.status,
        paymentStatus: body.paymentStatus ?? existing.paymentStatus,
        notes: body.notes ?? existing.notes,
        cancelReason: body.cancelReason ?? existing.cancelReason,
        ...(body.privacyCurtainsRequested !== undefined
          ? { privacyCurtainsRequested: Boolean(body.privacyCurtainsRequested) }
          : {}),
        ...(quote
          ? {
            totalAmount: quote.totalAmount,
            subtotalMinor: quote.subtotalMinor,
            discountMinor: quote.discountMinor,
            totalMinor: quote.totalMinor,
            currencyCode: quote.currencyCode
          }
          : {})
      },
      include: bookingInclude
    });
  });
  if (body.paymentStatus !== undefined && body.paymentStatus !== existing.paymentStatus) {
    scheduleDailyMetricsRefresh(existing.clubId, existing.startTime, updated.startTime);
  }
  await prisma.bookingStatusEvent.create({
    data: {
      bookingId: updated.id,
      status: updated.status,
      reason: "Patched by API",
      actorUserId: req.user.id
    }
  });
  scheduleDailyMetricsRefresh(existing.clubId, existing.startTime, updated.startTime);
  if (
    req.user.role === "CLUB_ADMIN" &&
    body.paymentStatus === "CONFIRMED" &&
    existing.paymentStatus !== "CONFIRMED"
  ) {
    runSideEffect("admin-payment-confirm-email", () =>
      sendGuestEmailOnAdminPaymentConfirmation({
        bookingId: updated.id,
        previousPaymentStatus: existing.paymentStatus
      })
    );
  }
  res.json(updated);
});

router.post("/:id/complete", requireAuth, async (req, res) => {
  const existing = await prisma.booking.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: "Booking not found" });
  if (req.user.role !== "CLUB_ADMIN" && existing.userId !== req.user.id) {
    return res.status(403).json({ error: "Forbidden" });
  }
  const courtReward=await findCourtRewardBooking(existing.id);
  if(courtReward&&(courtReward.status!=='BOOKED'||existing.status!=='CONFIRMED'))return res.status(409).json({code:'POINTS_BOOKING_LOCKED',error:'This reward booking is no longer active.'});
  const updated = await prisma.booking.update({
    where: { id: existing.id },
    data: { status: "COMPLETED", completedAt: new Date() }
  });
  await prisma.bookingStatusEvent.create({
    data: {
      bookingId: updated.id,
      status: "COMPLETED",
      actorUserId: req.user.id,
      reason: req.body.reason ?? "Marked completed"
    }
  });
  scheduleDailyMetricsRefresh(existing.clubId, existing.startTime);
  res.json(updated);
});

router.post("/:id/cancel", requireAuth, async (req, res) => {
  if (req.user.role !== "CLUB_ADMIN") {
    return res.status(403).json({
      error: "Cancellations must be requested through the club. Please contact us to cancel your booking.",
      code: "SELF_CANCEL_DISABLED"
    });
  }

  const parsed = bookingAdminCancelSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const existing = await prisma.booking.findUnique({
    where: { id: req.params.id },
    include: { court: { include: { bookingRule: true } }, user: true }
  });
  if (!existing) return res.status(404).json({ error: "Booking not found" });

  if(await findCourtRewardBooking(existing.id)){
    if(req.user.clubId!==existing.clubId)return res.status(403).json({error:'Forbidden'});
    const cancelled=await cancelCourtRewardBooking(existing.clubId,req.user,existing.id,parsed.data.reason);
    scheduleDailyMetricsRefresh(existing.clubId,existing.startTime);return res.json(cancelled);
  }
  const cancelReason = parsed.data.reason;

  const booking = await prisma.$transaction(async (tx) => {
    await clearBookingAddons(tx, req.params.id);
    return tx.booking.update({
      where: { id: req.params.id },
      data: {
        status: "CANCELLED",
        paymentStatus: "CANCELLED",
        cancelReason,
        cancelledAt: new Date()
      },
      include: { user: true, court: true, addonItems: true }
    });
  });

  await prisma.bookingStatusEvent.create({
    data: {
      bookingId: booking.id,
      status: booking.status,
      reason: cancelReason,
      actorUserId: req.user.id
    }
  });

  await writeAuditLog({
    userId: req.user.id,
    clubId: booking.clubId,
    action: "CANCEL",
    entityType: "Booking",
    entityId: booking.id,
    payload: { after: { status: "CANCELLED" }, meta: { reason: cancelReason } }
  });
  await enqueueOutboxEvent({
    aggregateType: "Booking",
    aggregateId: booking.id,
    eventType: "BOOKING_CANCELLED",
    payload: { bookingId: booking.id, reason: cancelReason },
    bookingId: booking.id
  });

  try {
    await notifyClubAdminsOfBookingEvent({
      booking,
      kind: "BOOKING_CANCELLED",
      cancelReason
    });
  } catch (error) {
    console.error("Failed to notify club admins of booking cancel:", error);
  }

  scheduleDailyMetricsRefresh(booking.clubId, booking.startTime);
  res.json(booking);

  const guestEmail = booking.user?.email;
  if (guestEmail) {
    runSideEffect("booking-cancel-email", () =>
      sendBookingCancelledEmail({ booking, userEmail: guestEmail, cancelReason })
    );
  }
});

router.post("/:id/release-unpaid", requireAuth, async (req, res, next) => {
  try {
    const existing = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { payment: true }
    });
    if (!existing) return res.status(404).json({ error: "Booking not found" });
    if (req.user.role !== "CLUB_ADMIN" && existing.userId !== req.user.id) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const booking = await releaseUnpaidBooking(
      existing.id,
      req.user.id,
      "Payment not completed"
    );
    res.json(booking);
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    return next(error);
  }
});

router.post("/:id/reschedule", requireAuth, async (req, res) => {
  const { startTime, durationMinutes } = req.body;
  if (!startTime || !durationMinutes) {
    return res.status(400).json({ error: "startTime and durationMinutes are required" });
  }
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id } });
  if (!booking) return res.status(404).json({ error: "Booking not found" });
  if (req.user.role !== "CLUB_ADMIN" && booking.userId !== req.user.id) {
    return res.status(403).json({ error: "Forbidden" });
  }

  if(await findCourtRewardBooking(booking.id))return res.status(409).json({code:'POINTS_BOOKING_LOCKED',error:'Contact the club to cancel this points booking, then redeem a new slot.'});
  const nextStart = new Date(startTime);
  const nextEnd = new Date(nextStart.getTime() + durationMinutes * 60000);
  await ensureNoOverlap({
    courtId: booking.courtId,
    startTime: nextStart,
    endTime: nextEnd,
    excludeBookingId: booking.id
  });
  await assertBookingSlotAllowed({
    courtId: booking.courtId,
    startTime: nextStart,
    endTime: nextEnd,
    excludeBookingId: booking.id
  });

  const updated = await prisma.booking.update({
    where: { id: req.params.id },
    data: { startTime: nextStart, endTime: nextEnd, durationMinutes }
  });
  await prisma.bookingStatusEvent.create({
    data: {
      bookingId: updated.id,
      status: updated.status,
      reason: "Rescheduled",
      actorUserId: req.user.id
    }
  });
  res.json(updated);
});

router.post("/:id/payment-intent", requireAuth, async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id } });
  if (!booking) return res.status(404).json({ error: "Booking not found" });
  if (req.user.role !== "CLUB_ADMIN" && booking.userId !== req.user.id) {
    return res.status(403).json({ error: "Forbidden" });
  }
  if(await findCourtRewardBooking(req.params.id))return res.status(409).json({code:'POINTS_BOOKING_SETTLED',error:'This court booking is already settled with loyalty points.'});
  const payment = await processPayment({
    bookingId: booking.id,
    clubId: booking.clubId,
    amount: booking.totalAmount,
    currency: "USD"
  });
  res.json({ payment });
});

router.delete("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  if(await findCourtRewardBooking(req.params.id))return res.status(409).json({code:'POINTS_BOOKING_LOCKED',error:'Cancel the reward booking to return points and retain its history.'});
  await prisma.booking.delete({ where: { id: req.params.id } });
  res.status(204).send();
});

export default router;
