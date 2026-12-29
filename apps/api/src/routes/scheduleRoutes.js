import { createRouter } from "../createRouter.js";
import { scheduleBlockCreateSchema } from "@padel/shared-types";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { assertSlotBlockAllowed } from "../services/slotAvailabilityService.js";

const router = createRouter();

router.get("/blocks", requireAuth, async (req, res) => {
  const date = new Date(req.query.date);
  if (Number.isNaN(date.getTime())) {
    return res.status(400).json({ error: "Invalid date" });
  }

  const dayStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayEnd = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1));
  const blocks = await prisma.slotBlock.findMany({
    where: {
      blockDate: { gte: dayStart, lt: dayEnd },
      releasedAt: null
    },
    include: { slotTemplate: true, court: true },
    orderBy: { createdAt: "desc" }
  });
  res.json(blocks);
});

router.post("/blocks", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const parsed = scheduleBlockCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const { courtId, slotTemplateId, blockDate, reason } = parsed.data;
  const [year, month, day] = blockDate.split("-").map(Number);
  const blockDateUtc = new Date(Date.UTC(year, month - 1, day));

  try {
    await assertSlotBlockAllowed({
      courtId,
      blockDate,
      slotTemplateId: slotTemplateId ?? null
    });
  } catch (error) {
    if (error.statusCode === 409 || error.statusCode === 404) {
      return res.status(error.statusCode).json({
        error: error.message,
        code: error.code,
        bookingId: error.bookingId
      });
    }
    throw error;
  }

  const block = await prisma.slotBlock.create({
    data: {
      courtId,
      slotTemplateId: slotTemplateId ?? null,
      blockDate: blockDateUtc,
      reason: reason ?? null,
      createdBy: req.user.id,
      clubId: req.user?.clubId ?? process.env.DEFAULT_CLUB_ID ?? null
    }
  });
  res.status(201).json(block);
});

router.post("/blocks/:id/release", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const block = await prisma.slotBlock.update({
    where: { id: req.params.id },
    data: { releasedAt: new Date() }
  });
  res.json(block);
});

export default router;
