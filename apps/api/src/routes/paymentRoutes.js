import { createRouter } from "../createRouter.js";
import { paymentCreateSchema, paymentStatusPatchSchema } from "@padel/shared-types";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { HttpError } from "../errors/httpError.js";
import { parseOrThrow } from "../utils/parseRequest.js";
import { processPayment } from "../services/paymentService.js";
import { enqueueOutboxEvent } from "../services/outboxService.js";
import { scheduleDailyMetricsRefresh } from "../services/report/dailyMetricsService.js";
import { getIdempotentResponse, storeIdempotentResponse } from "../services/idempotencyService.js";
import { createPaymentForBooking, getPaymentStatusByLookup, getAvailablePaymentProviders, cancelPendingCheckout } from "../payments/services/paymentOrchestrator.js";
import { getPaymentLogs } from "../payments/repositories/paymentRepository.js";
import { getPaymentMetricsSnapshot } from "../payments/services/paymentMetrics.js";
import { serializePaymentForAdmin } from "../services/paymentDisplayService.js";
import { runSideEffect } from "../utils/sideEffects.js";
import { sendGuestEmailOnAdminPaymentConfirmation } from "../services/bookingPaymentEmailService.js";

const router = createRouter();
const PAYMENT_STATUS_TRANSITIONS = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["REFUNDED"],
  FAILED: ["CONFIRMED"],
  CANCELLED: [],
  REFUNDED: []
};

router.get("/metrics", requireRole(["CLUB_ADMIN"]), async (_req, res) => {
  res.json(getPaymentMetricsSnapshot());
});

router.get("/available-providers", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  const providers = await getAvailablePaymentProviders();
  res.json({ providers });
});

router.get("/status/:lookupId", requireAuth, async (req, res) => {
  const isAdmin = req.user.role === "CLUB_ADMIN";
  const status = await getPaymentStatusByLookup(req.params.lookupId, req.user.id, isAdmin);
  res.json(status);
});

router.post("/checkout/:id/cancel", requireAuth, async (req, res) => {
  const payment = await cancelPendingCheckout(req.params.id, req.user.id);
  res.json({ ok: true, paymentId: payment.id, status: payment.status });
});

router.get("/:id/logs", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const payment = await prisma.payment.findUnique({ where: { id: req.params.id } });
  if (!payment) throw HttpError.notFound("Payment not found", "PAYMENT_NOT_FOUND");
  const logs = await getPaymentLogs(payment.id);
  res.json(logs);
});

router.get("/", requireRole(["CLUB_ADMIN"]), async (_req, res) => {
  const payments = await prisma.payment.findMany({
    include: {
      user: true,
      booking: { include: { user: true } }
    },
    orderBy: { createdAt: "desc" }
  });
  res.json(payments.map(serializePaymentForAdmin));
});

router.post("/create", requireAuth, async (req, res) => {
  const { bookingId } = parseOrThrow(paymentCreateSchema, req.body ?? {});
  const idempotencyKey = req.header("x-idempotency-key");
  const clubId = req.user?.clubId ?? null;
  const operation = "payment:create:benefit";
  if (idempotencyKey) {
    const prev = await getIdempotentResponse({ operation, key: idempotencyKey, clubId });
    if (prev?.responseJson) return res.status(prev.statusCode ?? 200).json(prev.responseJson);
  }
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw HttpError.notFound("Booking not found", "BOOKING_NOT_FOUND");
  if (req.user.role !== "CLUB_ADMIN" && booking.userId !== req.user.id) {
    throw HttpError.forbidden("Forbidden", "FORBIDDEN");
  }
  const payment = await createPaymentForBooking({
    bookingId,
    actorUserId: req.user.id,
    correlationId: req.requestId
  });
  const payload = {
    paymentId: payment.id,
    trackId: payment.trackId,
    status: payment.status,
    lifecycleStatus: payment.lifecycleStatus
  };
  await storeIdempotentResponse({ operation, key: idempotencyKey, clubId, responseJson: payload, statusCode: 201 });
  res.status(201).json(payload);
});

router.post("/", requireAuth, async (req, res) => {
  const { bookingId } = parseOrThrow(paymentCreateSchema, req.body ?? {});
  const idempotencyKey = req.header("x-idempotency-key");
  const clubId = req.user?.clubId ?? null;
  const operation = "payment:create";
  if (idempotencyKey) {
    const prev = await getIdempotentResponse({ operation, key: idempotencyKey, clubId });
    if (prev?.responseJson) return res.status(prev.statusCode ?? 200).json(prev.responseJson);
  }
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw HttpError.notFound("Booking not found", "BOOKING_NOT_FOUND");
  if (req.user.role !== "CLUB_ADMIN" && booking.userId !== req.user.id) {
    throw HttpError.forbidden("Forbidden", "FORBIDDEN");
  }

  const bookingCurrency = booking.currencyCode ?? "USD";
  const intent = await processPayment({
    bookingId: booking.id,
    amount: booking.totalAmount,
    currency: bookingCurrency
  });

  const payment = await prisma.payment.upsert({
    where: { bookingId: booking.id },
    create: {
      bookingId: booking.id,
      clubId: booking.clubId,
      userId: booking.userId,
      amount: booking.totalAmount,
      amountMinor: booking.totalMinor ?? BigInt(Math.round(booking.totalAmount * 100)),
      currency: bookingCurrency,
      currencyCode: bookingCurrency,
      provider: intent.provider,
      providerRef: intent.providerRef,
      status: intent.status
    },
    update: {
      providerRef: intent.providerRef,
      status: intent.status
    }
  });

  await prisma.booking.update({
    where: { id: booking.id },
    data: { paymentStatus: payment.status }
  });

  await prisma.paymentStatusEvent.create({
    data: {
      paymentId: payment.id,
      status: payment.status,
      actorUserId: req.user.id
    }
  });
  await enqueueOutboxEvent({
    aggregateType: "Payment",
    aggregateId: payment.id,
    eventType: "PAYMENT_UPDATED",
    payload: { paymentId: payment.id, bookingId: payment.bookingId, status: payment.status },
    bookingId: payment.bookingId ?? null
  });

  if (payment.status === "CONFIRMED") {
    await prisma.invoice.create({
      data: {
        bookingId: booking.id,
        userId: booking.userId,
        amount: booking.totalAmount,
        invoiceNo: `INV-${Date.now()}`
      }
    });
  }

  await storeIdempotentResponse({
    operation,
    key: idempotencyKey,
    clubId,
    responseJson: payment,
    statusCode: 201
  });
  res.status(201).json(payment);
});

router.patch("/:id/status", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(paymentStatusPatchSchema, req.body ?? {});
  const current = await prisma.payment.findUnique({ where: { id: req.params.id } });
  if (!current) throw HttpError.notFound("Payment not found", "PAYMENT_NOT_FOUND");
  const nextStatus = body.status;
  const allowed = PAYMENT_STATUS_TRANSITIONS[current.status] ?? [];
  if (nextStatus !== current.status && !allowed.includes(nextStatus)) {
    throw HttpError.badRequest(
      `Invalid payment transition from ${current.status} to ${nextStatus}`,
      "INVALID_PAYMENT_TRANSITION"
    );
  }

  const payment = await prisma.$transaction(async (tx) => {
    const updated = await tx.payment.update({
      where: { id: current.id },
      data: {
        status: nextStatus,
        transactionMeta: body.transactionMeta ?? {},
        paidAt: nextStatus === "CONFIRMED" ? new Date() : null
      }
    });
    if (updated.bookingId) {
      await tx.booking.update({
        where: { id: updated.bookingId },
        data: { paymentStatus: updated.status }
      });
    }
    await tx.paymentStatusEvent.create({
      data: {
        paymentId: updated.id,
        status: updated.status,
        reason: body.reason ?? null,
        actorUserId: req.user.id
      }
    });
    return updated;
  });
  await enqueueOutboxEvent({
    aggregateType: "Payment",
    aggregateId: payment.id,
    eventType: "PAYMENT_STATUS_CHANGED",
    payload: { paymentId: payment.id, bookingId: payment.bookingId, status: payment.status },
    bookingId: payment.bookingId ?? null
  });
  const refreshAt = payment.paidAt ?? payment.createdAt ?? new Date();
  scheduleDailyMetricsRefresh(payment.clubId, refreshAt);
  if (nextStatus === "CONFIRMED" && current.status !== "CONFIRMED" && payment.bookingId) {
    runSideEffect("admin-payment-confirm-email", () =>
      sendGuestEmailOnAdminPaymentConfirmation({
        bookingId: payment.bookingId,
        previousPaymentStatus: current.status
      })
    );
  }
  res.json(payment);
});

router.get("/invoices", requireAuth, async (req, res) => {
  const invoices = await prisma.invoice.findMany({
    where: req.user.role === "CLUB_ADMIN" ? undefined : { userId: req.user.id },
    orderBy: { issueDate: "desc" }
  });
  res.json(invoices);
});

export default router;
