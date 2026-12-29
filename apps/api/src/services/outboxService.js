import { prisma } from "../db.js";

export async function enqueueOutboxEvent({ aggregateType, aggregateId, eventType, payload, bookingId = null }) {
  return prisma.outboxEvent.create({
    data: {
      aggregateType,
      aggregateId,
      eventType,
      payload,
      bookingId
    }
  });
}
