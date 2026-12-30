import { z } from "zod";
import { prisma } from "../../db.js";
import { audit, check, expectVersion, growthTx, pageArgs, pageResult } from "./common.js";

export const FEEDBACK_TYPES = ["BOOKING", "TOURNAMENT", "GENERAL"];
export const FEEDBACK_STATUSES = ["NEW", "REVIEWED", "RESOLVED"];
const DAILY_LIMIT = 10;

const rating = z.number().int().min(1).max(5);
const comment = z.string().trim().max(2000);
export const feedbackSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("BOOKING"), bookingId: z.string().min(1), rating, message: comment.default("") }).strict(),
  z.object({ type: z.literal("TOURNAMENT"), eventId: z.string().min(1), rating, message: comment.default("") }).strict(),
  z.object({ type: z.literal("GENERAL"), rating: rating.optional(), message: comment.min(3) }).strict()
]);
const reviewSchema = z.object({
  status: z.enum(FEEDBACK_STATUSES), adminNote: z.string().trim().max(2000).default(""), version: z.number().int().positive()
}).strict();

const subject = {
  booking: { select: { id: true, startTime: true, court: { select: { id: true, name: true } } } },
  event: { select: { id: true, title: true, startsAt: true } }
};

// Staff notes, handling status and versions stay out of customer responses.
export const publicFeedback = row => ({
  id: row.id, type: row.type, bookingId: row.bookingId, eventId: row.eventId,
  rating: row.rating, message: row.message, createdAt: row.createdAt,
  ...(row.booking ? { booking: row.booking } : {}), ...(row.event ? { event: row.event } : {})
});

export async function submitFeedback(clubId, actor, input) {
  const data = feedbackSchema.parse(input);
  return growthTx(clubId, async tx => {
    const now = new Date();
    if (data.type === "BOOKING") {
      const booking = await tx.booking.findFirst({ where: { id: data.bookingId, userId: actor.id, OR: [{ clubId }, { court: { clubId } }] } });
      check(booking, "BOOKING_NOT_FOUND", "Booking not found", 404);
      check(["CONFIRMED", "COMPLETED"].includes(booking.status) && booking.endTime <= now, "FEEDBACK_NOT_READY", "You can rate a booking after it has been played");
      check(!(await tx.feedback.count({ where: { userId: actor.id, bookingId: booking.id } })), "FEEDBACK_EXISTS", "You have already rated this booking");
    }
    if (data.type === "TOURNAMENT") {
      const event = await tx.tournamentEvent.findFirst({ where: { id: data.eventId, clubId, status: { in: ["PUBLISHED", "ARCHIVED"] } } });
      check(event, "EVENT_NOT_FOUND", "Tournament not found", 404);
      const played = await tx.tournamentEntry.count({ where: { category: { eventId: event.id }, status: "CONFIRMED", OR: [{ captainId: actor.id }, { partnerId: actor.id }] } });
      check(played, "FEEDBACK_NOT_ALLOWED", "Only players in this tournament can rate it", 403);
      check(event.endsAt <= now, "FEEDBACK_NOT_READY", "You can rate a tournament after it has finished");
      check(!(await tx.feedback.count({ where: { userId: actor.id, eventId: event.id } })), "FEEDBACK_EXISTS", "You have already rated this tournament");
    }
    if (data.type === "GENERAL") {
      const recent = await tx.feedback.count({ where: { userId: actor.id, type: "GENERAL", createdAt: { gt: new Date(now.getTime() - 86400000) } } });
      check(recent < DAILY_LIMIT, "FEEDBACK_LIMIT", "You have reached today's feedback limit. Please try again tomorrow.", 429);
    }
    return tx.feedback.create({ data: { ...data, clubId, userId: actor.id }, include: subject });
  });
}

export async function myFeedback(clubId, actor, query) {
  const rows = await prisma.feedback.findMany({ where: { clubId, userId: actor.id }, include: subject, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...pageArgs(query) });
  return pageResult(rows.map(publicFeedback), query);
}

export async function listFeedback(clubId, query) {
  const type = FEEDBACK_TYPES.includes(query.type) ? query.type : undefined;
  const status = FEEDBACK_STATUSES.includes(query.status) ? query.status : undefined;
  const rows = await prisma.feedback.findMany({
    where: { clubId, type, status }, include: { ...subject, user: { select: { id: true, fullName: true, email: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...pageArgs(query)
  });
  return pageResult(rows, query);
}

export async function feedbackSummary(clubId) {
  const [groups, open] = await Promise.all([
    prisma.feedback.groupBy({ by: ["type"], where: { clubId }, _count: { _all: true }, _avg: { rating: true } }),
    prisma.feedback.count({ where: { clubId, status: "NEW" } })
  ]);
  return {
    open, total: groups.reduce((sum, g) => sum + g._count._all, 0),
    byType: FEEDBACK_TYPES.map(type => {
      const g = groups.find(x => x.type === type);
      return { type, count: g?._count._all ?? 0, averageRating: g?._avg.rating ?? null };
    })
  };
}

export async function reviewFeedback(clubId, actor, id, input) {
  const { version, ...data } = reviewSchema.parse(input);
  return growthTx(clubId, async tx => {
    const row = await tx.feedback.findFirst({ where: { id, clubId } });
    check(row, "FEEDBACK_NOT_FOUND", "Feedback not found", 404);
    expectVersion(row, version);
    const saved = await tx.feedback.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
    await audit(tx, actor, clubId, "REVIEW", "Feedback", id, { status: data.status });
    return saved;
  });
}
