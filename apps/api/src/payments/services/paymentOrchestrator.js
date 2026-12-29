import { prisma } from "../../db.js";
import { HttpError } from "../../errors/httpError.js";
import { enqueueOutboxEvent } from "../../services/outboxService.js";
import { scheduleDailyMetricsRefresh } from "../../services/report/dailyMetricsService.js";
import { clearBookingAddons } from "../../services/bookingPricingService.js";
import { materializeBookingFromPayment } from "../../services/checkoutMaterializationService.js";
import { notifyClubAdminsOfBookingEvent } from "../../services/notificationService.js";
import { runSideEffect } from "../../utils/sideEffects.js";
import {
  sendBookingConfirmedEmail,
  sendBookingPaymentPendingEmail,
  sendBookingReservedCashEmail
} from "../../services/emailTemplates.js";
import {
  getAvailableProvidersForClub,
  getGateway,
  hasMisconfiguredProvider,
  loadClubPaymentOptions,
  resolveOnlineProvider
} from "../gateways/gatewayRegistry.js";
import {
  classifyBenefitGatewayResult,
  mapGatewayCallbackOutcome,
  shouldSkipAmountCheckOnFailure
} from "../gateways/BenefitGateway.js";
import {
  classifyEazyGatewayResult,
  mapEazyCallbackOutcome,
  shouldSkipEazyAmountCheckOnFailure
} from "../gateways/EazyGateway.js";
import { mockGateway, buildMockOnlineIntent, buildGatewayIntent } from "../gateways/MockGateway.js";
import { assertPaymentMethodAllowedForClub } from "../../services/bookingPolicyService.js";
import {
  appendPaymentEvent,
  appendPaymentLog,
  findPaymentByBookingId,
  findPaymentById,
  findPaymentByReferenceNumber,
  findPaymentByTrackId,
  generateTrackId
} from "../repositories/paymentRepository.js";
import { redactSecrets } from "../utils/redactSecrets.js";
import { mapProviderStatusToLifecycle, isSuccessLifecycle } from "../utils/paymentLifecycleMapper.js";
import {
  recordCallbackLatency,
  recordDuplicateCallback,
  recordGatewayLatency,
  recordPaymentFailed,
  recordPaymentSuccess,
  recordVerificationFailure
} from "./paymentMetrics.js";
import { assertBenefitGatewayNotRiskLocked } from "./paymentRiskLockService.js";

function amountMatches(payment, gatewayAmount, currencyCode) {
  if (!gatewayAmount) return true;
  const parsed = Number.parseFloat(String(gatewayAmount));
  if (Number.isNaN(parsed)) return true;
  const minor = typeof payment.amountMinor === "bigint"
    ? payment.amountMinor
    : BigInt(payment.amountMinor ?? 0);
  if (currencyCode === "BHD") {
    const expected = Number(minor) / 100;
    return Math.abs(parsed - expected) < 0.001;
  }
  const expected = Number(minor) / 100;
  return Math.abs(parsed - expected) < 0.01;
}

function paymentLookupId(payment) {
  return payment.trackId ?? payment.referenceNumber ?? payment.id;
}

/** Prisma string columns reject numeric gateway ids from Benefit JSON. */
function asOptionalDbString(value) {
  if (value == null || value === "") return null;
  return String(value);
}

function usesTrackIdProvider(provider) {
  return provider === "BENEFIT_GATEWAY" || provider === "EAZY_GATEWAY" || provider === "APPLE_PAY";
}

function isEazyMpgsProvider(provider) {
  return provider === "EAZY_GATEWAY" || provider === "APPLE_PAY";
}

function classifyGatewayResult(provider, providerStatus, errorText = "") {
  if (isEazyMpgsProvider(provider)) {
    return classifyEazyGatewayResult(providerStatus, errorText);
  }
  return classifyBenefitGatewayResult(providerStatus, errorText);
}

function mapProviderCallbackOutcome(provider, classification, success) {
  if (isEazyMpgsProvider(provider)) {
    return mapEazyCallbackOutcome(classification, success);
  }
  return mapGatewayCallbackOutcome(classification, success);
}

function shouldSkipAmountCheck(provider, classification, success) {
  if (!success) {
    if (isEazyMpgsProvider(provider)) {
      return shouldSkipEazyAmountCheckOnFailure(classification);
    }
    return shouldSkipAmountCheckOnFailure(classification);
  }
  return false;
}

export async function getAvailablePaymentProviders(clubId = null) {
  return getAvailableProvidersForClub(clubId);
}

export async function resolvePaymentIntent(input) {
  if (hasMisconfiguredProvider()) {
    throw HttpError.serviceUnavailable("Payment gateway misconfigured", "PAYMENT_GATEWAY_MISCONFIGURED");
  }

  const paymentMethod = input.paymentMethod ?? "ONLINE";
  const clubId = input.clubId ?? null;
  const onlineProvider = input.onlinePaymentProvider ?? input.onlineProvider ?? null;
  await assertPaymentMethodAllowedForClub(clubId, paymentMethod, onlineProvider);

  if (paymentMethod === "CASH_ON_ARRIVAL") {
    return mockGateway.createPaymentIntent(input);
  }

  const paymentOptions = await loadClubPaymentOptions(clubId);
  const resolution = resolveOnlineProvider(onlineProvider, paymentOptions);
  if (resolution.error === "NO_PROVIDERS") {
    if (process.env.NODE_ENV === "production") {
      throw HttpError.serviceUnavailable("No payment providers available", "NO_PAYMENT_PROVIDERS");
    }
    return buildMockOnlineIntent(input);
  }
  if (resolution.error) {
    throw HttpError.badRequest("Online payment provider required", "PAYMENT_PROVIDER_REQUIRED", {
      availableProviders: resolution.availableProviders
    });
  }

  if (resolution.provider === "MOCK") {
    return buildMockOnlineIntent(input);
  }

  return buildGatewayIntent(input, resolution.provider);
}

export async function createPaymentForBooking({
  bookingId,
  actorUserId,
  correlationId,
  provider = "BENEFIT_GATEWAY"
}) {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw HttpError.notFound("Booking not found", "BOOKING_NOT_FOUND");

  const existing = await findPaymentByBookingId(bookingId);
  if (existing?.status === "CONFIRMED") {
    return existing;
  }

  const trackId = usesTrackIdProvider(provider)
    ? (existing?.trackId ?? generateTrackId(bookingId))
    : null;

  const payment = await prisma.$transaction(async (tx) => {
    const row = await tx.payment.upsert({
      where: { bookingId },
      create: {
        bookingId,
        clubId: booking.clubId,
        userId: booking.userId,
        amount: booking.totalAmount,
        amountMinor: booking.totalMinor,
        currency: booking.currencyCode,
        currencyCode: booking.currencyCode,
        provider,
        providerRef: trackId ?? bookingId,
        method: provider === "BENEFIT_PAY"
          ? "BENEFIT_PAY"
          : provider === "EAZY_GATEWAY"
            ? "CARD"
            : provider === "APPLE_PAY"
              ? "APPLE_PAY"
              : "BENEFIT_GATEWAY",
        status: "PENDING",
        trackId,
        merchantOrderId: bookingId,
        lifecycleStatus: "CREATED"
      },
      update: {
        trackId: existing?.trackId ? undefined : trackId,
        lifecycleStatus: existing?.lifecycleStatus ?? "CREATED"
      }
    });

    const referenceNumber = provider === "BENEFIT_PAY" ? row.id : row.referenceNumber;
    const updated = referenceNumber && referenceNumber !== row.referenceNumber
      ? await tx.payment.update({
        where: { id: row.id },
        data: { referenceNumber }
      })
      : row;

    await appendPaymentEvent(tx, { paymentId: updated.id, eventType: "CREATED" });
    await tx.paymentStatusEvent.create({
      data: { paymentId: updated.id, status: "PENDING", actorUserId: actorUserId ?? null }
    });
    return updated;
  });

  return findPaymentById(payment.id);
}

function paymentOwnerUserId(payment) {
  return payment.userId ?? payment.booking?.userId ?? payment.gatewayMetadata?.checkoutDraft?.userId ?? null;
}

function assertPaymentAccess(payment, actorUserId) {
  const ownerId = paymentOwnerUserId(payment);
  if (ownerId !== actorUserId) {
    return prisma.user.findUnique({ where: { id: actorUserId } }).then((user) => {
      if (user?.role !== "CLUB_ADMIN") {
        throw HttpError.forbidden("Forbidden", "FORBIDDEN");
      }
    });
  }
  return Promise.resolve();
}

function buildInitContext(payment, correlationId) {
  const checkoutRef = payment.bookingId ?? payment.id;
  return {
    trackId: payment.trackId,
    referenceNumber: payment.referenceNumber ?? payment.id,
    paymentId: payment.id,
    merchantOrderId: payment.merchantOrderId ?? checkoutRef,
    amount: payment.amount,
    amountMinor: payment.amountMinor,
    currencyCode: payment.currencyCode,
    customerId: paymentOwnerUserId(payment) ?? "",
    bookingId: checkoutRef,
    clubId: payment.clubId ?? payment.gatewayMetadata?.checkoutDraft?.clubId,
    correlationId
  };
}

async function enrichInitContext(payment, correlationId) {
  const ctx = buildInitContext(payment, correlationId);
  if (isEazyMpgsProvider(payment.provider)) {
    const userId = paymentOwnerUserId(payment);
    if (userId) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { email: true }
      });
      if (user?.email) {
        ctx.customerEmail = user.email;
      }
    }
  }
  return ctx;
}

export async function initCheckout({
  paymentId,
  bookingId,
  actorUserId,
  correlationId,
  ipAddress
}) {
  if (hasMisconfiguredProvider()) {
    throw HttpError.serviceUnavailable("Payment gateway misconfigured", "PAYMENT_GATEWAY_MISCONFIGURED");
  }

  const payment = paymentId
    ? await findPaymentById(paymentId)
    : bookingId
      ? await findPaymentByBookingId(bookingId)
      : null;
  if (!payment) throw HttpError.notFound("Payment not found", "PAYMENT_NOT_FOUND");

  await assertPaymentAccess(payment, actorUserId);
  if (payment.status === "CONFIRMED" && payment.bookingId) {
    return { alreadyConfirmed: true, payment, paymentProvider: payment.provider };
  }

  if (payment.provider === "BENEFIT_GATEWAY") {
    const ownerId = paymentOwnerUserId(payment) ?? actorUserId;
    await assertBenefitGatewayNotRiskLocked(ownerId);
  }

  const gw = getGateway(payment.provider);
  const startedAt = Date.now();
  const initContext = await enrichInitContext(payment, correlationId);
  const initResult = await gw.init(initContext);
  recordGatewayLatency(Date.now() - startedAt);

  await prisma.$transaction(async (tx) => {
    await appendPaymentLog(tx, {
      paymentId: payment.id,
      direction: "REQUEST",
      payloadJson: initResult.requestPayload,
      correlationId,
      ipAddress
    });
    await appendPaymentEvent(tx, {
      paymentId: payment.id,
      eventType: "INITIATED",
      metadata: { mode: initResult.mode }
    });
    const initMetadata = isEazyMpgsProvider(payment.provider) && initResult.sessionParams
      ? {
        successIndicator: initResult.sessionParams.successIndicator,
        sessionId: initResult.sessionParams.sessionId,
        sessionVersion: initResult.sessionParams.sessionVersion
      }
      : {};
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        lifecycleStatus: "INITIATED",
        referenceNumber: payment.referenceNumber ?? (payment.provider === "BENEFIT_PAY" ? payment.id : undefined),
        gatewayMetadata: Object.keys(initMetadata).length
          ? { ...(payment.gatewayMetadata ?? {}), ...initMetadata }
          : undefined
      }
    });
  });

  const refreshed = await findPaymentById(payment.id);
  if (initResult.mode === "redirect") {
    return {
      mode: "redirect",
      paymentProvider: payment.provider,
      redirectUrl: initResult.redirectUrl,
      formFields: initResult.formFields,
      trackId: refreshed.trackId,
      referenceNumber: refreshed.referenceNumber,
      paymentId: payment.id
    };
  }

  return {
    mode: "popup",
    paymentProvider: payment.provider,
    sessionParams: initResult.sessionParams,
    inAppJsUrl: initResult.requestPayload?.inAppJsUrl,
    checkoutUrl: initResult.requestPayload?.checkoutUrl,
    referenceNumber: refreshed.referenceNumber ?? refreshed.id,
    paymentId: payment.id
  };
}

/** @deprecated use initCheckout */
export const initBenefitPayment = initCheckout;

async function finalizePaymentSuccess({
  payment,
  processed,
  actorUserId,
  correlationId,
  ipAddress,
  direction,
  skipInquiry = false
}) {
  let activePayment = payment;
  if (!payment.booking) {
    try {
      await prisma.$transaction(async (tx) => {
        await materializeBookingFromPayment(tx, payment, actorUserId);
      });
    } catch (error) {
      if (error?.statusCode === 409 || error?.message?.includes("already booked")) {
        throw HttpError.conflict("Slot no longer available after payment", "SLOT_UNAVAILABLE_AFTER_PAYMENT");
      }
      throw error;
    }
    activePayment = await findPaymentById(payment.id);
  }

  const booking = activePayment.booking;
  if (!booking) throw HttpError.notFound("Booking not found", "BOOKING_NOT_FOUND");

  const gw = getGateway(payment.provider);
  let verified = processed;
  let inquiry = null;

  // Callback/verify already reported success before entering finalize. A flaky
  // post-capture inquiry must not abort paidAt/invoice/email (Benefit Gateway
  // often returns non-CAPTURED on inquiry even after CAPTURED trandata).
  if (!skipInquiry && usesTrackIdProvider(payment.provider)) {
    try {
      inquiry = await gw.inquiry({ trackId: payment.trackId });
    } catch {
      inquiry = null;
    }
    if (inquiry && !inquiry.success) {
      recordVerificationFailure();
      console.warn(
        `[payments] inquiry failed after successful callback; continuing finalize paymentId=${payment.id} trackId=${payment.trackId} providerStatus=${inquiry.providerStatus ?? "n/a"}`
      );
      inquiry = null;
    } else if (inquiry?.success) {
      verified = inquiry;
    }
  }

  const lifecycleStatus = mapProviderStatusToLifecycle(
    payment.provider,
    verified.providerStatus ?? verified.internalStatus,
    { verified: true, completed: true }
  );

  const gatewayMetadata = {
    ...(processed.gatewayMetadata ?? {}),
    inquiry: inquiry?.raw ?? null,
    providerStatus: verified.providerStatus
  };

  await prisma.$transaction(async (tx) => {
    await appendPaymentLog(tx, {
      paymentId: payment.id,
      direction,
      payloadJson: processed.raw ?? processed.gatewayMetadata ?? {},
      correlationId,
      ipAddress,
      latencyMs: processed.latencyMs ?? null
    });
    if (inquiry) {
      await appendPaymentLog(tx, {
        paymentId: payment.id,
        direction: payment.provider === "BENEFIT_PAY" ? "CHECK_STATUS" : "INQUIRY",
        payloadJson: inquiry.raw ?? inquiry.gatewayMetadata ?? {},
        correlationId,
        ipAddress,
        latencyMs: inquiry.latencyMs ?? null
      });
    }
    await appendPaymentEvent(tx, {
      paymentId: payment.id,
      eventType: "CAPTURED",
      metadata: { result: verified.providerStatus }
    });
    await appendPaymentEvent(tx, {
      paymentId: payment.id,
      eventType: "VERIFIED",
      metadata: { provider: payment.provider }
    });

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "CONFIRMED",
        lifecycleStatus,
        paidAt: new Date(),
        gatewayPaymentId: asOptionalDbString(verified.gatewayMetadata?.gatewayPaymentId),
        gatewayTransactionId: asOptionalDbString(verified.gatewayMetadata?.gatewayTransactionId),
        referenceId: asOptionalDbString(verified.gatewayMetadata?.referenceId),
        providerRef: paymentLookupId(activePayment),
        gatewayMetadata: {
          ...(activePayment.gatewayMetadata ?? {}),
          ...gatewayMetadata
        },
        transactionMeta: gatewayMetadata
      }
    });
    await tx.booking.update({
      where: { id: booking.id },
      data: { paymentStatus: "CONFIRMED" }
    });
    await tx.paymentStatusEvent.create({
      data: { paymentId: activePayment.id, status: "CONFIRMED", actorUserId: actorUserId ?? null }
    });

    const existingInvoice = await tx.invoice.findFirst({ where: { bookingId: booking.id } });
    if (!existingInvoice) {
      await tx.invoice.create({
        data: {
          bookingId: booking.id,
          userId: booking.userId,
          amount: booking.totalAmount,
          invoiceNo: `INV-${Date.now()}`
        }
      });
    }
  });

  await enqueueOutboxEvent({
    aggregateType: "Payment",
    aggregateId: activePayment.id,
    eventType: "PAYMENT_STATUS_CHANGED",
    payload: { paymentId: activePayment.id, bookingId: booking.id, status: "CONFIRMED" },
    bookingId: booking.id
  });

  await enqueueOutboxEvent({
    aggregateType: "Booking",
    aggregateId: booking.id,
    eventType: "BOOKING_CREATED",
    payload: { bookingId: booking.id, userId: booking.userId },
    bookingId: booking.id
  });

  recordPaymentSuccess();
  scheduleDailyMetricsRefresh(booking.clubId, booking.startTime);

  // Prefer id lookup — track/reference re-fetch can miss and silently skip email.
  let refreshed = await findPaymentById(activePayment.id);
  if (!refreshed?.booking && activePayment.trackId) {
    refreshed = await findPaymentByTrackId(activePayment.trackId);
  }
  if (!refreshed?.booking && activePayment.referenceNumber) {
    refreshed = await findPaymentByReferenceNumber(activePayment.referenceNumber);
  }
  if (!refreshed?.booking) {
    refreshed = activePayment;
  }

  const emailBooking = refreshed?.booking;
  const userEmail = emailBooking?.user?.email;
  if (emailBooking && userEmail) {
    runSideEffect("booking-paid-email", () =>
      sendBookingConfirmedEmail({
        booking: emailBooking,
        userEmail,
        confirmationSource: "online"
      })
    );
  } else {
    console.warn(
      `[payments] booking confirmed email skipped paymentId=${activePayment.id} hasBooking=${Boolean(emailBooking)} hasEmail=${Boolean(userEmail)}`
    );
  }

  runSideEffect("booking-paid-notify", () => {
    if (!emailBooking) return Promise.resolve();
    return notifyClubAdminsOfBookingEvent({
      booking: emailBooking,
      kind: "BOOKING_CREATED"
    });
  });

  return refreshed;
}

async function finalizePaymentFailure({
  payment,
  processed,
  actorUserId,
  correlationId,
  ipAddress,
  direction,
  inquiry: inquiryInput = null
}) {
  const classification = classifyGatewayResult(
    payment.provider,
    processed.providerStatus,
    processed.gatewayMetadata?.errorText
  );
  const isCancelled = classification === "user_cancelled" || classification === "risk_denied";
  const paymentStatus = isCancelled ? "CANCELLED" : "FAILED";
  const bookingPaymentStatus = isCancelled ? "CANCELLED" : "FAILED";
  const eventType = isCancelled
    ? "CANCELLED"
    : (processed.gatewayMetadata?.error ? "ERROR" : "FAILED");

  let inquiry = inquiryInput;
  if (usesTrackIdProvider(payment.provider) && payment.trackId && inquiry === null) {
    try {
      inquiry = await getGateway(payment.provider).inquiry({ trackId: payment.trackId });
    } catch {
      inquiry = null;
    }
  }

  const gatewayMetadata = {
    ...(processed.gatewayMetadata ?? {}),
    error: processed.gatewayMetadata?.error,
    errorText: processed.gatewayMetadata?.errorText,
    providerStatus: processed.providerStatus,
    classification,
    inquiry: inquiry?.raw ?? inquiry?.gatewayMetadata ?? null,
    raw: processed.raw
  };

  await prisma.$transaction(async (tx) => {
    await appendPaymentLog(tx, {
      paymentId: payment.id,
      direction,
      payloadJson: redactSecrets(processed.raw ?? gatewayMetadata),
      correlationId,
      ipAddress
    });
    if (inquiry) {
      await appendPaymentLog(tx, {
        paymentId: payment.id,
        direction: "INQUIRY",
        payloadJson: inquiry.raw ?? inquiry.gatewayMetadata ?? {},
        correlationId,
        ipAddress,
        latencyMs: inquiry.latencyMs ?? null
      });
    }
    await appendPaymentEvent(tx, {
      paymentId: payment.id,
      eventType,
      metadata: gatewayMetadata
    });
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: paymentStatus,
        lifecycleStatus: "FAILED",
        gatewayMetadata: {
          ...(payment.gatewayMetadata ?? {}),
          ...gatewayMetadata
        },
        transactionMeta: gatewayMetadata
      }
    });
    if (payment.bookingId) {
      await clearBookingAddons(tx, payment.bookingId);
      await tx.booking.update({
        where: { id: payment.bookingId },
        data: {
          paymentStatus: bookingPaymentStatus,
          status: "CANCELLED",
          cancelReason: processed.gatewayMetadata?.errorText ?? processed.providerStatus ?? "Payment failed",
          cancelledAt: new Date()
        }
      });
      await tx.bookingStatusEvent.create({
        data: {
          bookingId: payment.bookingId,
          status: "CANCELLED",
          reason: processed.gatewayMetadata?.errorText ?? processed.providerStatus ?? "Payment failed",
          actorUserId: actorUserId ?? null
        }
      });
    }
    await tx.paymentStatusEvent.create({
      data: { paymentId: payment.id, status: paymentStatus, actorUserId: actorUserId ?? null }
    });
  });
  recordPaymentFailed();
  if (payment.booking?.clubId) {
    scheduleDailyMetricsRefresh(payment.booking.clubId, payment.booking.startTime);
  }
  return findPaymentById(payment.id);
}

export async function verifyAndFinalize({
  paymentId,
  bookingId,
  actorUserId,
  correlationId,
  ipAddress
}) {
  const payment = bookingId
    ? await findPaymentByBookingId(bookingId)
    : await findPaymentById(paymentId);
  if (!payment) throw HttpError.notFound("Payment not found", "PAYMENT_NOT_FOUND");

  await assertPaymentAccess(payment, actorUserId);

  if (payment.status === "CONFIRMED" && payment.bookingId && payment.paidAt) {
    return { payment, duplicate: true, outcome: "success", retryable: false };
  }

  // Half-finished finalize: booking linked (materialize ran) but paidAt never set
  // (inquiry abort or Prisma type error). Complete without flaky inquiry.
  if (payment.bookingId && !payment.paidAt) {
    const result = await finalizePaymentSuccess({
      payment,
      processed: {
        success: true,
        providerStatus: "CAPTURED",
        internalStatus: "CAPTURED",
        gatewayMetadata: payment.gatewayMetadata ?? {},
        raw: payment.transactionMeta ?? payment.gatewayMetadata ?? {}
      },
      actorUserId,
      correlationId,
      ipAddress,
      direction: payment.provider === "BENEFIT_PAY" ? "CHECK_STATUS" : "INQUIRY",
      skipInquiry: true
    });
    return { payment: result, duplicate: false, outcome: "success", retryable: false };
  }

  const gw = getGateway(payment.provider);
  const processed = await gw.verify(buildInitContext(payment, correlationId));

  if (processed.retryable) {
    await prisma.$transaction(async (tx) => {
      await appendPaymentLog(tx, {
        paymentId: payment.id,
        direction: "CHECK_STATUS",
        payloadJson: processed.raw ?? {},
        correlationId,
        ipAddress,
        latencyMs: processed.latencyMs ?? null
      });
      await tx.payment.update({
        where: { id: payment.id },
        data: { lifecycleStatus: "PENDING" }
      });
    });
    return {
      payment: await findPaymentById(payment.id),
      duplicate: false,
      outcome: "pending",
      retryable: true
    };
  }

  if (processed.success) {
    const result = await finalizePaymentSuccess({
      payment,
      processed,
      actorUserId,
      correlationId,
      ipAddress,
      direction: payment.provider === "BENEFIT_PAY" ? "CHECK_STATUS" : "INQUIRY",
      skipInquiry: payment.provider === "BENEFIT_PAY"
    });
    return { payment: result, duplicate: false, outcome: "success", retryable: false };
  }

  const result = await finalizePaymentFailure({
    payment,
    processed,
    actorUserId,
    correlationId,
    ipAddress,
    direction: payment.provider === "BENEFIT_PAY" ? "CHECK_STATUS" : "CALLBACK"
  });
  return { payment: result, duplicate: false, outcome: "failed", retryable: false };
}

function resolveCallbackTrackId(processed, body) {
  const fromProcessed = String(processed.trackId ?? "").trim();
  if (fromProcessed) return fromProcessed;
  const lower = {};
  for (const [k, v] of Object.entries(body ?? {})) {
    lower[k.toLowerCase()] = v;
  }
  return String(lower.trackid ?? lower.track_id ?? "").trim();
}

export async function processGatewayCallback({
  provider,
  body,
  isErrorPath,
  correlationId,
  ipAddress
}) {
  const startedAt = Date.now();
  const gw = getGateway(provider);

  let callbackBody = body ?? {};
  if (isEazyMpgsProvider(provider)) {
    const preTrackId = String(callbackBody.trackId ?? callbackBody.trackid ?? "").trim();
    if (preTrackId) {
      const prePayment = await findPaymentByTrackId(preTrackId);
      const storedIndicator = prePayment?.gatewayMetadata?.successIndicator;
      if (storedIndicator) {
        callbackBody = { ...callbackBody, _successIndicator: storedIndicator };
      }
    }
  }

  let processed = isErrorPath
    ? await gw.processError(callbackBody)
    : await gw.processCallback(callbackBody);

  const trackId = resolveCallbackTrackId(processed, body);
  if (trackId && !processed.trackId) {
    processed = { ...processed, trackId };
  }
  if (!processed.trackId) {
    throw HttpError.badRequest("Invalid callback: missing trackId", "INVALID_CALLBACK");
  }

  const payment = await findPaymentByTrackId(processed.trackId);
  if (!payment) {
    throw HttpError.notFound("Payment not found", "PAYMENT_NOT_FOUND");
  }

  const classification = classifyGatewayResult(
    provider,
    processed.providerStatus,
    processed.gatewayMetadata?.errorText
  );
  const callbackOutcome = mapProviderCallbackOutcome(provider, classification, processed.success);

  // Booking linked but paidAt missing = materialize/partial finalize. Do not treat as
  // finished duplicate; allow a successful callback to complete invoice/email.
  // Also do not finalizeFailure these rows on a later non-success callback.
  const finalizeIncomplete = Boolean(payment.bookingId) && !payment.paidAt;
  if (
    !finalizeIncomplete
    && (payment.status === "CONFIRMED" || isSuccessLifecycle(payment.lifecycleStatus))
  ) {
    recordDuplicateCallback();
    await prisma.$transaction(async (tx) => {
      await appendPaymentEvent(tx, {
        paymentId: payment.id,
        eventType: "DUPLICATE_CALLBACK",
        metadata: { result: processed.providerStatus }
      });
      await appendPaymentLog(tx, {
        paymentId: payment.id,
        direction: isErrorPath ? "ERROR" : "CALLBACK",
        payloadJson: processed.raw ?? {},
        correlationId,
        ipAddress
      });
    });
    recordCallbackLatency(Date.now() - startedAt);
    return { payment, duplicate: true, outcome: "success", bookingId: payment.bookingId };
  }

  if (finalizeIncomplete && !processed.success) {
    // Keep the booking; complete finalize from prior CAPTURED instead of failing.
    const result = await finalizePaymentSuccess({
      payment,
      processed: {
        success: true,
        providerStatus: "CAPTURED",
        internalStatus: "CAPTURED",
        gatewayMetadata: {
          ...(payment.gatewayMetadata ?? {}),
          ...(processed.gatewayMetadata ?? {})
        },
        raw: processed.raw ?? payment.transactionMeta ?? {}
      },
      correlationId,
      ipAddress,
      direction: "CALLBACK",
      skipInquiry: true
    });
    recordCallbackLatency(Date.now() - startedAt);
    return { payment: result, duplicate: false, outcome: "success", bookingId: result.bookingId };
  }

  const udf2 = processed.gatewayMetadata?.udfs?.udf2;
  const paymentRef = payment.bookingId ?? payment.id;
  if (!isEazyMpgsProvider(provider) && udf2 && udf2 !== paymentRef) {
    throw HttpError.badRequest("Callback booking mismatch", "CALLBACK_TAMPERED");
  }
  const amount = processed.gatewayMetadata?.amount ?? processed.raw?.amt;
  const skipAmountCheck = !processed.success && shouldSkipAmountCheck(provider, classification, processed.success);
  if (!skipAmountCheck && !amountMatches(payment, amount, payment.currencyCode)) {
    throw HttpError.badRequest("Callback amount mismatch", "CALLBACK_AMOUNT_MISMATCH");
  }

  let result;
  if (processed.success) {
    result = await finalizePaymentSuccess({
      payment,
      processed,
      correlationId,
      ipAddress,
      direction: "CALLBACK"
    });
    recordCallbackLatency(Date.now() - startedAt);
    return { payment: result, duplicate: false, outcome: "success", bookingId: result.bookingId };
  }

  result = await finalizePaymentFailure({
    payment,
    processed,
    correlationId,
    ipAddress,
    direction: isErrorPath ? "ERROR" : "CALLBACK"
  });
  recordCallbackLatency(Date.now() - startedAt);
  return { payment: result, duplicate: false, outcome: callbackOutcome, bookingId: result.bookingId };
}

/** @deprecated */
export const processBenefitCallback = (opts) => processGatewayCallback({
  ...opts,
  provider: "BENEFIT_GATEWAY"
});

export async function cancelPendingCheckout(paymentId, actorUserId) {
  const payment = await findPaymentById(paymentId);
  if (!payment) throw HttpError.notFound("Payment not found", "PAYMENT_NOT_FOUND");
  await assertPaymentAccess(payment, actorUserId);
  if (payment.bookingId) {
    throw HttpError.badRequest("Payment already linked to a booking", "CHECKOUT_ALREADY_MATERIALIZED");
  }
  if (payment.status === "CONFIRMED") {
    return payment;
  }
  await prisma.payment.update({
    where: { id: payment.id },
    data: { status: "CANCELLED", lifecycleStatus: "FAILED" }
  });
  return findPaymentById(payment.id);
}

export async function getPaymentStatusByLookup(lookupId, actorUserId, isAdmin) {
  let payment = await findPaymentByTrackId(lookupId);
  if (!payment) {
    payment = await findPaymentByReferenceNumber(lookupId);
  }
  if (!payment) {
    payment = await findPaymentById(lookupId);
  }
  if (!payment) throw HttpError.notFound("Payment not found", "PAYMENT_NOT_FOUND");
  const ownerId = paymentOwnerUserId(payment);
  if (!isAdmin && ownerId !== actorUserId) {
    throw HttpError.forbidden("Forbidden", "FORBIDDEN");
  }
  return {
    trackId: payment.trackId,
    referenceNumber: payment.referenceNumber,
    paymentProvider: payment.provider,
    status: payment.status,
    lifecycleStatus: payment.lifecycleStatus,
    bookingId: payment.bookingId,
    paymentId: payment.id,
    retryable: payment.status === "PENDING" || payment.status === "FAILED",
    amount: payment.amount,
    currencyCode: payment.currencyCode
  };
}

/** @deprecated */
export const getPaymentStatusByTrackId = getPaymentStatusByLookup;

export function getFrontendReturnUrl(lookupId, outcome, provider, extra = {}) {
  const base = (process.env.FRONTEND_URL ?? "http://localhost:5173").split(",")[0].trim();
  const params = new URLSearchParams({ outcome });
  if (provider === "BENEFIT_PAY") {
    params.set("referenceNumber", lookupId);
  } else {
    params.set("trackId", lookupId ?? "");
  }
  if (extra.bookingId) params.set("bookingId", extra.bookingId);
  if (extra.paymentId) params.set("paymentId", extra.paymentId);
  return `${base}/booking/payment/return?${params.toString()}`;
}

/**
 * API hop for BENEFIT browser redirect after /response callback.
 * BENEFIT often POSTs to the REDIRECT= URL; static member-site nginx returns 405 for POST.
 */
export function getBenefitGatewayBrowserReturnUrl(lookupId, outcome, extra = {}) {
  const base = (process.env.API_PUBLIC_BASE_URL ?? process.env.API_PUBLIC_URL ?? "")
    .replace(/\/$/, "");
  if (!base) {
    return getFrontendReturnUrl(lookupId, outcome, "BENEFIT_GATEWAY", extra);
  }
  const params = new URLSearchParams({ outcome, trackId: lookupId ?? "" });
  if (extra.bookingId) params.set("bookingId", extra.bookingId);
  if (extra.paymentId) params.set("paymentId", extra.paymentId);
  return `${base}/api/payments/benefit-gateway/return?${params.toString()}`;
}

/** BENEFIT hosted gateway expects plain text body: REDIRECT=<browser return URL> */
export function buildBenefitGatewayRedirectBody(
  lookupId,
  outcome,
  provider = "BENEFIT_GATEWAY",
  extra = {}
) {
  const redirectTarget = provider === "BENEFIT_GATEWAY"
    ? getBenefitGatewayBrowserReturnUrl(lookupId, outcome, extra)
    : getFrontendReturnUrl(lookupId, outcome, provider, extra);
  return `REDIRECT=${redirectTarget}`;
}

export function selectBookingEmailSender({ booking, userEmail, paymentMethod, paymentStatus, paymentProvider }) {
  if (paymentMethod === "CASH_ON_ARRIVAL" && paymentStatus === "PENDING") {
    return sendBookingReservedCashEmail({ booking, userEmail });
  }
  if (paymentStatus === "PENDING" && paymentProvider && paymentProvider !== "MOCK") {
    return sendBookingPaymentPendingEmail({ booking, userEmail });
  }
  if (paymentStatus === "CONFIRMED") {
    return sendBookingConfirmedEmail({ booking, userEmail });
  }
  return null;
}
