import { prisma } from "../db.js";

export const bookingRepository = {
  findOverlap({ courtId, startTime, endTime, excludeBookingId }) {
    return prisma.booking.findFirst({
      where: {
        id: excludeBookingId ? { not: excludeBookingId } : undefined,
        courtId,
        status: { in: ["CONFIRMED", "COMPLETED"] },
        startTime: { lt: endTime },
        endTime: { gt: startTime }
      }
    });
  },
  createBooking(data) {
    return prisma.booking.create({ data, include: { court: true, user: true } });
  }
};
