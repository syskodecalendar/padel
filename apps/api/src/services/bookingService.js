import { bookingRepository } from "../repositories/bookingRepository.js";
import { prisma } from "../db.js";
import { clearBookingAddons } from "./bookingPricingService.js";
import { scheduleDailyMetricsRefresh } from "./report/dailyMetricsService.js";

export async function releaseUnpaidBooking(bookingId, actorUserId, reason = "Payment not completed") {
  const existing = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { payment: true }
  });
  if (!existing) {
    const error = new Error("Booking not found");
    error.statusCode = 404;
    throw error;
  }
  if (existing.status === "CANCELLED") {
    return existing;
  }
  if (!["PENDING", "FAILED"].includes(existing.paymentStatus)) {
    const error = new Error("Booking is not eligible for payment release");
    error.statusCode = 409;
    error.code = "NOT_UNPAID";
    throw error;
  }

  const booking = await prisma.$transaction(async (tx) => {
    await clearBookingAddons(tx, bookingId);
    if (existing.payment && existing.payment.status !== "CONFIRMED") {
      await tx.payment.update({
        where: { id: existing.payment.id },
        data: { status: "CANCELLED", lifecycleStatus: "FAILED" }
      });
    }
    return tx.booking.update({
      where: { id: bookingId },
      data: {
        status: "CANCELLED",
        paymentStatus: "CANCELLED",
        cancelReason: reason,
        cancelledAt: new Date()
      }
    });
  });

  await prisma.bookingStatusEvent.create({
    data: {
      bookingId: booking.id,
      status: "CANCELLED",
      reason,
      actorUserId: actorUserId ?? null
    }
  });

  scheduleDailyMetricsRefresh(booking.clubId, booking.startTime);
  return booking;
}

export async function ensureNoOverlap({ courtId, startTime, endTime, excludeBookingId }) {
  const overlap = await bookingRepository.findOverlap({ courtId, startTime, endTime, excludeBookingId });
  if (overlap) {
    const error = new Error("Selected slot is already booked");
    error.statusCode = 409;
    throw error;
  }
}
