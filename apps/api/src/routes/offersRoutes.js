import { createRouter } from "../createRouter.js";
import { z } from "zod";
import { offerApplicableQuerySchema, offerHintsSchema, offerWriteSchema } from "@padel/shared-types";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { writeAuditLog } from "../services/auditService.js";
import {
  computeOfferHints,
  findApplicableOffers,
  serializeAppliedOffer
} from "../services/bookingPricingService.js";

const router = createRouter();

const offerWriteBodySchema = offerWriteSchema.superRefine((data, ctx) => {
  if (data.activeFromDate > data.activeToDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "activeToDate must be on or after activeFromDate",
      path: ["activeToDate"]
    });
  }
  if (data.discountType === "PERCENTAGE" && data.discountValue > 100) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Percentage cannot exceed 100",
      path: ["discountValue"]
    });
  }
  data.timeWindows.forEach((window, index) => {
    if (window.startTime >= window.endTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "endTime must be after startTime",
        path: ["timeWindows", index, "endTime"]
      });
    }
  });
});

function getClubId(req) {
  return req.user?.clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
}

async function resolveClubIdForHints(req, courtIds = []) {
  const fromUser = getClubId(req);
  if (fromUser) return fromUser;

  if (courtIds.length > 0) {
    const court = await prisma.court.findUnique({
      where: { id: courtIds[0] },
      select: { clubId: true }
    });
    if (court?.clubId) return court.clubId;
  }

  const fallbackCourt = await prisma.court.findFirst({
    where: { isActive: true },
    select: { clubId: true },
    orderBy: { createdAt: "asc" }
  });
  return fallbackCourt?.clubId ?? null;
}

function assertClubAccessToOffer(req, offer) {
  const clubId = getClubId(req);
  if (!clubId || !offer.clubId) return true;
  return offer.clubId === clubId;
}

function parseOfferWriteBody(body) {
  const parsed = offerWriteBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    const error = new Error("Invalid offer payload");
    error.statusCode = 400;
    error.details = parsed.error.flatten();
    throw error;
  }
  return parsed.data;
}

function offerDataFromInput(input) {
  const discountType = input.discountType === "FLAT" ? "FLAT" : "PERCENTAGE";
  const discountValue = Number(input.discountValue ?? 0);
  return {
    discountType,
    discountValueMinor: discountType === "FLAT" ? BigInt(Math.round(discountValue * 100)) : BigInt(0),
    discountPercentBps: discountType === "PERCENTAGE" ? Math.round(discountValue * 100) : 0,
    title: input.title,
    description: input.description ?? null,
    activeFromDate: new Date(input.activeFromDate),
    activeToDate: new Date(input.activeToDate),
    daysOfWeek: input.daysOfWeek,
    status: input.status ?? "ACTIVE",
    priority: Number(input.priority ?? 1),
    timeWindows: input.timeWindows,
    courtIds: input.courtIds ?? []
  };
}

router.post("/hints", async (req, res) => {
  const parsed = offerHintsSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const clubId = await resolveClubIdForHints(req, parsed.data.courtIds);
  if (!clubId) {
    return res.json({ slotsWithOffers: [], courtsWithOffers: [] });
  }

  const hints = await computeOfferHints({
    clubId,
    slots: parsed.data.slots,
    courtIds: parsed.data.courtIds
  });

  res.json(hints);
});

router.get("/applicable", requireAuth, async (req, res) => {
  const parsed = offerApplicableQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const court = await prisma.court.findUnique({ where: { id: parsed.data.courtId } });
  if (!court) return res.status(404).json({ error: "Court not found" });

  const clubId = court.clubId ?? getClubId(req);
  const startTime = new Date(parsed.data.startTime);
  const applicable = await findApplicableOffers({
    clubId,
    courtId: parsed.data.courtId,
    startTime
  });

  res.json({
    offers: applicable.map((offer) => serializeAppliedOffer(offer, 0n)),
    recommendedOfferId: applicable[0]?.id ?? null
  });
});

router.get("/", requireAuth, async (req, res) => {
  const clubId = getClubId(req);
  const where = {
    ...(clubId ? { clubId } : {}),
    ...(req.query.status ? { status: req.query.status } : {})
  };
  const offers = await prisma.offer.findMany({
    where,
    include: {
      timeWindows: true,
      courts: { include: { court: true } }
    },
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }]
  });
  res.json(offers);
});

router.post("/", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const clubId = getClubId(req);
  if (!clubId) return res.status(400).json({ error: "Club context missing" });

  let input;
  try {
    input = parseOfferWriteBody(req.body);
  } catch (error) {
    return res.status(error.statusCode ?? 400).json({ error: error.details ?? error.message });
  }

  const data = offerDataFromInput(input);

  const offer = await prisma.offer.create({
    data: {
      clubId,
      title: data.title,
      description: data.description,
      discountType: data.discountType,
      discountValueMinor: data.discountValueMinor,
      discountPercentBps: data.discountPercentBps,
      activeFromDate: data.activeFromDate,
      activeToDate: data.activeToDate,
      daysOfWeek: data.daysOfWeek,
      status: data.status,
      priority: data.priority,
      timeWindows: {
        create: data.timeWindows.map((window) => ({
          startTime: window.startTime,
          endTime: window.endTime
        }))
      },
      courts: {
        create: data.courtIds.map((courtId) => ({ courtId }))
      }
    },
    include: { timeWindows: true, courts: true }
  });

  await writeAuditLog({
    userId: req.user.id,
    action: "CREATE",
    entityType: "Offer",
    entityId: offer.id
  });

  res.status(201).json(offer);
});

router.put("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const existing = await prisma.offer.findUnique({
    where: { id: req.params.id },
    include: { timeWindows: true, courts: true }
  });
  if (!existing) return res.status(404).json({ error: "Offer not found" });
  if (!assertClubAccessToOffer(req, existing)) {
    return res.status(403).json({ error: "Forbidden" });
  }

  let input;
  try {
    input = parseOfferWriteBody(req.body);
  } catch (error) {
    return res.status(error.statusCode ?? 400).json({ error: error.details ?? error.message });
  }

  const data = offerDataFromInput(input);

  const offer = await prisma.$transaction(async (tx) => {
    await tx.offerTimeWindow.deleteMany({ where: { offerId: existing.id } });
    await tx.offerCourt.deleteMany({ where: { offerId: existing.id } });
    return tx.offer.update({
      where: { id: existing.id },
      data: {
        title: data.title,
        description: data.description,
        discountType: data.discountType,
        discountValueMinor: data.discountValueMinor,
        discountPercentBps: data.discountPercentBps,
        activeFromDate: data.activeFromDate,
        activeToDate: data.activeToDate,
        daysOfWeek: data.daysOfWeek,
        status: data.status,
        priority: data.priority,
        timeWindows: {
          create: data.timeWindows.map((window) => ({
            startTime: window.startTime,
            endTime: window.endTime
          }))
        },
        courts: {
          create: data.courtIds.map((courtId) => ({ courtId }))
        }
      },
      include: { timeWindows: true, courts: true }
    });
  });

  await writeAuditLog({
    userId: req.user.id,
    action: "UPDATE",
    entityType: "Offer",
    entityId: offer.id
  });

  res.json(offer);
});

router.delete("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const existing = await prisma.offer.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: "Offer not found" });
  if (!assertClubAccessToOffer(req, existing)) {
    return res.status(403).json({ error: "Forbidden" });
  }
  await prisma.offer.delete({ where: { id: existing.id } });
  await writeAuditLog({
    userId: req.user.id,
    action: "DELETE",
    entityType: "Offer",
    entityId: existing.id
  });
  res.status(204).send();
});

export default router;
