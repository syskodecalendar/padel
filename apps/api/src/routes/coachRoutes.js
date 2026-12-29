import { createRouter } from "../createRouter.js";
import {
  coachAvailabilityWriteSchema,
  coachSessionWriteSchema,
  coachWriteSchema
} from "@padel/shared-types";
import { prisma } from "../db.js";
import { requireRole } from "../middleware/auth.js";
import { HttpError } from "../errors/httpError.js";
import { parseOrThrow } from "../utils/parseRequest.js";

const router = createRouter();

router.get("/", async (_req, res) => {
  const coaches = await prisma.coach.findMany({ include: { availability: true } });
  res.json(coaches);
});

router.post("/", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(coachWriteSchema, req.body ?? {});
  const coach = await prisma.coach.create({
    data: {
      fullName: body.fullName,
      email: body.email ?? null,
      phone: body.phone ?? null,
      status: body.status ?? "ACTIVE",
      bio: body.bio,
      specialties: body.specialties ?? [],
      certifications: body.certifications ?? []
    }
  });
  res.status(201).json(coach);
});

router.post("/:coachId/availability", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(coachAvailabilityWriteSchema, req.body ?? {});
  const overlap = await prisma.coachAvailability.findFirst({
    where: {
      coachId: req.params.coachId,
      dayOfWeek: body.dayOfWeek,
      startTime: { lt: body.endTime },
      endTime: { gt: body.startTime }
    }
  });
  if (overlap) {
    throw HttpError.conflict("Availability overlaps existing window", "AVAILABILITY_OVERLAP");
  }

  const availability = await prisma.coachAvailability.create({
    data: {
      coachId: req.params.coachId,
      courtId: body.courtId ?? null,
      dayOfWeek: body.dayOfWeek,
      startTime: body.startTime,
      endTime: body.endTime
    }
  });
  res.status(201).json(availability);
});

router.put("/:coachId/availability/:availabilityId", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const availability = await prisma.coachAvailability.update({
    where: { id: req.params.availabilityId },
    data: req.body
  });
  res.json(availability);
});

router.delete("/:coachId/availability/:availabilityId", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  await prisma.coachAvailability.delete({ where: { id: req.params.availabilityId } });
  res.status(204).send();
});

router.put("/:coachId", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(coachWriteSchema.partial(), req.body ?? {});
  const existing = await prisma.coach.findUnique({ where: { id: req.params.coachId } });
  if (!existing) throw HttpError.notFound("Coach not found", "COACH_NOT_FOUND");
  const coach = await prisma.coach.update({
    where: { id: req.params.coachId },
    data: {
      fullName: body.fullName ?? existing.fullName,
      email: body.email ?? existing.email,
      phone: body.phone ?? existing.phone,
      status: body.status ?? existing.status,
      bio: body.bio ?? existing.bio,
      specialties: body.specialties ?? existing.specialties,
      certifications: body.certifications ?? existing.certifications
    }
  });
  res.json(coach);
});

router.delete("/:coachId", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  await prisma.coach.delete({ where: { id: req.params.coachId } });
  res.status(204).send();
});

router.get("/sessions/all", requireRole(["CLUB_ADMIN"]), async (_req, res) => {
  const sessions = await prisma.coachSession.findMany({
    include: { coach: true, booking: true },
    orderBy: { id: "desc" }
  });
  res.json(sessions);
});

router.post("/sessions", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(coachSessionWriteSchema, req.body ?? {});
  const session = await prisma.coachSession.create({
    data: {
      coachId: body.coachId,
      bookingId: body.bookingId,
      sessionType: body.sessionType ?? "individual",
      notes: body.notes ?? null
    },
    include: { coach: true, booking: true }
  });
  res.status(201).json(session);
});

router.put("/sessions/:sessionId", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const session = await prisma.coachSession.update({
    where: { id: req.params.sessionId },
    data: req.body
  });
  res.json(session);
});

router.delete("/sessions/:sessionId", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  await prisma.coachSession.delete({ where: { id: req.params.sessionId } });
  res.status(204).send();
});

export default router;
