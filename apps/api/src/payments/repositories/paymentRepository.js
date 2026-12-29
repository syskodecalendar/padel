import { prisma } from "../../db.js";
import crypto from "crypto";

export function generateTrackId(bookingId) {
  const short = String(bookingId).replace(/-/g, "").slice(0, 8);
  return `${short}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
}

export async function findPaymentByReferenceNumber(referenceNumber) {
  return prisma.payment.findUnique({
    where: { referenceNumber },
    include: {
      user: true,
      booking: { include: { user: true, court: true, addonItems: true } }
    }
  });
}

export async function findPaymentByTrackId(trackId) {
  return prisma.payment.findUnique({
    where: { trackId },
    include: {
      user: true,
      booking: { include: { user: true, court: true, addonItems: true } }
    }
  });
}

export async function findPaymentById(paymentId) {
  return prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      user: true,
      booking: { include: { user: true, court: true, addonItems: true } }
    }
  });
}

export async function findPaymentByBookingId(bookingId) {
  return prisma.payment.findUnique({
    where: { bookingId },
    include: {
      user: true,
      booking: { include: { user: true, court: true, addonItems: true } }
    }
  });
}

export async function appendPaymentLog(tx, {
  paymentId,
  direction,
  payloadJson,
  correlationId,
  ipAddress,
  latencyMs
}) {
  return tx.paymentLog.create({
    data: {
      paymentId,
      direction,
      payloadJson,
      correlationId: correlationId ?? null,
      ipAddress: ipAddress ?? null,
      latencyMs: latencyMs ?? null
    }
  });
}

export async function appendPaymentEvent(tx, { paymentId, eventType, metadata }) {
  return tx.paymentEvent.create({
    data: {
      paymentId,
      eventType,
      metadata: metadata ?? null
    }
  });
}

export async function getPaymentLogs(paymentId, limit = 50) {
  return prisma.paymentLog.findMany({
    where: { paymentId },
    orderBy: { createdAt: "desc" },
    take: limit
  });
}
