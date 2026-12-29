import { createRouter } from "../createRouter.js";
import {
  courtPricingPutSchema,
  courtScheduleSyncSchema,
  courtSlotTemplateSchema,
  courtWriteSchema
} from "@padel/shared-types";
import { syncCourtSchedule } from "../services/courtScheduleSyncService.js";
import { getCourtPricing, putCourtPricing, seedDefaultCourtPricing } from "../services/courtPricingService.js";
import { prisma } from "../db.js";
import { requireRole } from "../middleware/auth.js";
import { writeAuditLog } from "../services/auditService.js";
import { deleteCourtById } from "../services/courtDeleteService.js";
import { assertCourtNameAvailable } from "../services/courtNameService.js";
import { resolveClubCurrencyCode } from "../services/clubCurrencyService.js";
import { parseOrThrow } from "../utils/parseRequest.js";
import { uploadCourtImages } from "../services/uploadInlineFileService.js";

const router = createRouter();

function getClubId(req) {
  return req.user?.clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
}

router.get("/", async (req, res) => {
  const where = req.user?.role === "CLUB_ADMIN" ? {} : { isActive: true };
  const courts = await prisma.court.findMany({ where, orderBy: { name: "asc" } });
  res.json(courts);
});

router.get("/availability", async (req, res) => {
  const date = new Date(req.query.date);
  if (Number.isNaN(date.getTime())) return res.status(400).json({ error: "Invalid date" });

  const dayOfWeek = date.getUTCDay();
  const slots = await prisma.courtSlot.findMany({
    where: { dayOfWeek },
    include: { court: true },
    orderBy: [{ court: { name: "asc" } }, { startTime: "asc" }]
  });

  res.json(slots);
});

async function courtWriteData(body, clubId) {
  const basePrice = Number(body.basePrice ?? 0);
  const currencyCode = body.currencyCode ?? await resolveClubCurrencyCode(clubId);
  return {
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.surface !== undefined ? { surface: body.surface } : {}),
    ...(body.basePrice !== undefined ? {
      basePrice,
      basePriceMinor: BigInt(Math.round(basePrice * 100))
    } : {}),
    ...(body.isIndoor !== undefined ? { isIndoor: Boolean(body.isIndoor) } : {}),
    ...(body.privacyCurtainsAvailable !== undefined
      ? { privacyCurtainsAvailable: Boolean(body.privacyCurtainsAvailable) }
      : {}),
    ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
    ...(body.rules !== undefined ? { rules: body.rules } : {}),
    currencyCode
  };
}

router.post("/", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(courtWriteSchema, req.body ?? {});
  const clubId = getClubId(req);
  await assertCourtNameAvailable({ clubId, name: body.name });
  const court = await prisma.court.create({
    data: {
      ...await courtWriteData(body, clubId),
      clubId,
      bookingRule: { create: {} }
    },
    include: { bookingRule: true }
  });
  await seedDefaultCourtPricing(court.id);
  await writeAuditLog({
    userId: req.user.id,
    action: "CREATE",
    entityType: "Court",
    entityId: court.id,
    payload: req.body
  });
  const pricing = await getCourtPricing(court.id);
  res.status(201).json({ ...court, pricing });
});

router.post("/full", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const { court: courtBody, pricing, images = [], existingImageIds = [] } = req.body ?? {};
  const body = parseOrThrow(courtWriteSchema, courtBody ?? {});
  const clubId = getClubId(req);
  await assertCourtNameAvailable({ clubId, name: body.name });

  const court = await prisma.$transaction(async (tx) => {
    const created = await tx.court.create({
      data: {
        ...await courtWriteData(body, clubId),
        clubId,
        bookingRule: { create: {} }
      },
      include: { bookingRule: true }
    });
    return created;
  });

  let imageFileIds = [...(Array.isArray(existingImageIds) ? existingImageIds.map(String) : [])];
  const uploadedIds = await uploadCourtImages({
    clubId,
    uploadedById: req.user.id,
    courtId: court.id,
    images
  });
  imageFileIds = [...imageFileIds, ...uploadedIds];

  if (imageFileIds.length > 0) {
    const rules = body.rules && typeof body.rules === "object" ? { ...body.rules } : {};
    rules.images = imageFileIds;
    await prisma.court.update({
      where: { id: court.id },
      data: { rules }
    });
  }

  let pricingResult = null;
  if (pricing) {
    const pricingBody = parseOrThrow(courtPricingPutSchema, pricing);
    pricingResult = await putCourtPricing(court.id, pricingBody, { syncSchedule: true });
  } else {
    await seedDefaultCourtPricing(court.id);
    pricingResult = await getCourtPricing(court.id);
  }

  await writeAuditLog({
    userId: req.user.id,
    action: "CREATE",
    entityType: "Court",
    entityId: court.id,
    payload: { full: true }
  });

  const updated = await prisma.court.findUnique({ where: { id: court.id } });
  res.status(201).json({ ...updated, pricing: pricingResult });
});

router.put("/:id/full", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const { court: courtBody, pricing, images = [], existingImageIds = [] } = req.body ?? {};
  const existing = await prisma.court.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: "Court not found" });

  const body = parseOrThrow(courtWriteSchema.partial(), courtBody ?? {});
  if (body.name !== undefined) {
    await assertCourtNameAvailable({
      clubId: existing.clubId ?? getClubId(req),
      name: body.name,
      excludeCourtId: existing.id
    });
  }

  let imageFileIds = [...(Array.isArray(existingImageIds) ? existingImageIds.map(String) : [])];
  const uploadedIds = await uploadCourtImages({
    clubId: existing.clubId ?? getClubId(req),
    uploadedById: req.user.id,
    courtId: existing.id,
    images
  });
  imageFileIds = [...imageFileIds, ...uploadedIds];

  const writeData = await courtWriteData(body, existing.clubId ?? getClubId(req));
  if (imageFileIds.length > 0 || body.rules !== undefined) {
    const rules = body.rules && typeof body.rules === "object"
      ? { ...body.rules }
      : (existing.rules && typeof existing.rules === "object" ? { ...existing.rules } : {});
    if (imageFileIds.length > 0) rules.images = imageFileIds;
    writeData.rules = rules;
  }

  const court = await prisma.court.update({
    where: { id: existing.id },
    data: writeData
  });

  let pricingResult = null;
  if (pricing) {
    const pricingBody = parseOrThrow(courtPricingPutSchema, pricing);
    pricingResult = await putCourtPricing(court.id, pricingBody, { syncSchedule: true });
  } else {
    pricingResult = await getCourtPricing(court.id);
  }

  await writeAuditLog({
    userId: req.user.id,
    action: "UPDATE",
    entityType: "Court",
    entityId: court.id,
    payload: { full: true }
  });

  res.json({ ...court, pricing: pricingResult });
});

router.put("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(courtWriteSchema.partial(), req.body ?? {});
  const existing = await prisma.court.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: "Court not found" });
  if (body.name !== undefined) {
    await assertCourtNameAvailable({
      clubId: existing.clubId ?? getClubId(req),
      name: body.name,
      excludeCourtId: existing.id
    });
  }
  const court = await prisma.court.update({
    where: { id: req.params.id },
    data: await courtWriteData(body, existing.clubId ?? getClubId(req))
  });
  await writeAuditLog({
    userId: req.user.id,
    action: "UPDATE",
    entityType: "Court",
    entityId: court.id,
    payload: req.body
  });
  res.json(court);
});

router.get("/:id/pricing", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const pricing = await getCourtPricing(req.params.id);
  if (!pricing) return res.status(404).json({ error: "Court not found" });
  return res.json(pricing);
});

router.put("/:id/pricing", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(courtPricingPutSchema, req.body ?? {});
  const blockedByStart = new Map();
  if (Array.isArray(body.blockedSlotStarts)) {
    for (const start of body.blockedSlotStarts) {
      blockedByStart.set(start, true);
    }
  }
  const pricing = await putCourtPricing(req.params.id, body, {
    syncSchedule: true,
    blockedByStart
  });
  if (!pricing) return res.status(404).json({ error: "Court not found" });
  await writeAuditLog({
    userId: req.user.id,
    action: "UPDATE",
    entityType: "CourtPricing",
    entityId: req.params.id,
    payload: { bandCount: body.bands.length }
  });
  return res.json(pricing);
});

router.put("/:id/schedule", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(courtScheduleSyncSchema, req.body ?? {});
  const result = await syncCourtSchedule(req.params.id, body);
  if (!result) return res.status(404).json({ error: "Court not found" });
  await writeAuditLog({
    userId: req.user.id,
    action: "UPDATE",
    entityType: "CourtSchedule",
    entityId: req.params.id,
    payload: {
      slotCount: result.slotCount,
      templateCount: result.templateCount
    }
  });
  res.json({
    slotCount: result.slotCount,
    templateCount: result.templateCount,
    slots: result.slots,
    templates: result.templates.map((row) => ({
      ...row,
      priceMinor: row.priceMinor.toString()
    }))
  });
});

router.delete("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const result = await deleteCourtById(req.params.id);
  await writeAuditLog({
    userId: req.user.id,
    action: result.mode === "soft" ? "SOFT_DELETE" : "DELETE",
    entityType: "Court",
    entityId: result.courtId,
    payload: { code: result.code, name: result.name }
  });

  if (result.mode === "soft") {
    return res.status(200).json({
      code: result.code,
      message: result.message,
      courtId: result.courtId,
      name: result.name
    });
  }

  return res.status(200).json({
    code: result.code,
    message: result.message,
    courtId: result.courtId,
    name: result.name
  });
});

router.get("/:id/slots", async (req, res) => {
  const slots = await prisma.courtSlot.findMany({
    where: { courtId: req.params.id },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }]
  });
  res.json(slots);
});

router.post("/:id/slots", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const slot = await prisma.courtSlot.create({
    data: {
      courtId: req.params.id,
      dayOfWeek: req.body.dayOfWeek,
      startTime: req.body.startTime,
      endTime: req.body.endTime,
      isPeak: Boolean(req.body.isPeak),
      capacity: req.body.capacity ?? 4
    }
  });
  res.status(201).json(slot);
});

router.put("/:id/slots/:slotId", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const slot = await prisma.courtSlot.update({ where: { id: req.params.slotId }, data: req.body });
  res.json(slot);
});

router.delete("/:id/slots/:slotId", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  await prisma.courtSlot.delete({ where: { id: req.params.slotId } });
  res.status(204).send();
});

router.get("/:id/slot-templates", async (req, res) => {
  const templates = await prisma.courtSlotTemplate.findMany({
    where: { courtId: req.params.id },
    orderBy: [{ dayOfWeek: "asc" }, { startLocalTime: "asc" }]
  });
  res.json(templates);
});

router.post("/:id/slot-templates", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(courtSlotTemplateSchema, req.body ?? {});
  const court = await prisma.court.findUnique({ where: { id: req.params.id } });
  if (!court) return res.status(404).json({ error: "Court not found" });
  const priceMinor = BigInt(Math.round(Number(body.priceMinor ?? 0)));
  const template = await prisma.courtSlotTemplate.create({
    data: {
      courtId: req.params.id,
      dayOfWeek: body.dayOfWeek,
      startLocalTime: body.startLocalTime,
      endLocalTime: body.endLocalTime,
      isActive: body.isActive ?? true,
      isBlockedDefault: Boolean(body.isBlockedDefault),
      blockReasonDefault: body.blockReasonDefault ?? null,
      priceMinor,
      currencyCode: court.currencyCode ?? await resolveClubCurrencyCode(court.clubId)
    }
  });
  res.status(201).json(template);
});

router.delete("/:id/slot-templates/:templateId", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  await prisma.courtSlotTemplate.delete({ where: { id: req.params.templateId } });
  res.status(204).send();
});

router.get("/:id/rules", async (req, res) => {
  const rule = await prisma.bookingRule.findUnique({ where: { courtId: req.params.id } });
  res.json(rule);
});

router.put("/:id/rules", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const rule = await prisma.bookingRule.upsert({
    where: { courtId: req.params.id },
    create: { courtId: req.params.id, ...req.body },
    update: req.body
  });
  res.json(rule);
});

export default router;
