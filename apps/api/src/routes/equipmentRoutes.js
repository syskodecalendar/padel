import { createRouter } from "../createRouter.js";
import { equipmentWriteSchema } from "@padel/shared-types";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { resolveClubCurrencyCode } from "../services/clubCurrencyService.js";
import {
  equipmentHasCommittedAddons,
  listEquipmentRows
} from "../services/equipmentService.js";
import { HttpError } from "../errors/httpError.js";
import { parseOrThrow } from "../utils/parseRequest.js";
import { uploadEquipmentImage } from "../services/uploadInlineFileService.js";

function equipmentWriteData(body, existing = null) {
  const sessionRateMinor = body.sessionRate != null
    ? BigInt(Math.round(Number(body.sessionRate) * 100))
    : existing?.sessionRateMinor;
  const salePackPriceMinor = body.salePackPrice != null
    ? BigInt(Math.round(Number(body.salePackPrice) * 100))
    : existing?.salePackPriceMinor;
  return {
    ...(body.name != null ? { name: body.name } : {}),
    ...(body.code !== undefined ? { code: body.code } : {}),
    ...(body.quantityTotal != null ? { quantityTotal: body.quantityTotal } : {}),
    ...(sessionRateMinor != null ? { sessionRateMinor } : {}),
    ...(body.rentEnabled != null ? { rentEnabled: body.rentEnabled } : {}),
    ...(body.saleEnabled != null ? { saleEnabled: body.saleEnabled } : {}),
    ...(body.salePackSize != null ? { salePackSize: Math.max(1, Number(body.salePackSize) || 1) } : {}),
    ...(salePackPriceMinor != null ? { salePackPriceMinor } : {}),
    ...(body.currencyCode != null ? { currencyCode: body.currencyCode } : {}),
    ...(body.status != null ? { status: body.status } : {}),
    ...(body.condition != null ? { condition: body.condition } : {}),
    ...(body.lowStockThreshold != null ? { lowStockThreshold: body.lowStockThreshold } : {}),
    ...(body.notes !== undefined ? { notes: body.notes } : {})
  };
}

const router = createRouter();

router.get("/bookable", async (_req, res) => {
  const items = await listEquipmentRows({ status: "ACTIVE" });
  res.json(items);
});

router.get("/", requireAuth, async (_req, res) => {
  const items = await listEquipmentRows();
  res.json(items);
});

router.post("/", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const { image, ...rest } = req.body ?? {};
  const body = parseOrThrow(equipmentWriteSchema, rest ?? {});

  const clubId = req.user?.clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
  const currencyCode = body.currencyCode
    ?? await resolveClubCurrencyCode(clubId);

  const item = await prisma.equipment.create({
    data: {
      clubId,
      code: body.code ?? null,
      name: body.name,
      quantityTotal: body.quantityTotal,
      quantityReserved: 0,
      sessionRateMinor: BigInt(Math.round(Number(body.sessionRate ?? 0) * 100)),
      rentEnabled: body.rentEnabled ?? true,
      saleEnabled: body.saleEnabled ?? false,
      salePackSize: Math.max(1, Number(body.salePackSize ?? 1) || 1),
      salePackPriceMinor: BigInt(Math.round(Number(body.salePackPrice ?? 0) * 100)),
      currencyCode,
      status: body.status ?? "ACTIVE",
      condition: body.condition ?? "GOOD",
      lowStockThreshold: body.lowStockThreshold ?? 0,
      notes: body.notes ?? null
    }
  });

  if (image?.base64Data && image?.filename && image?.mimeType) {
    await uploadEquipmentImage({
      clubId,
      uploadedById: req.user.id,
      equipmentId: item.id,
      image
    });
  }

  const created = (await listEquipmentRows()).find((row) => row.id === item.id);
  res.status(201).json(created);
});

router.put("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const { image, ...rest } = req.body ?? {};
  const body = parseOrThrow(equipmentWriteSchema.partial(), rest ?? {});
  const existing = await prisma.equipment.findUnique({ where: { id: req.params.id } });
  if (!existing) throw HttpError.notFound("Equipment not found", "EQUIPMENT_NOT_FOUND");

  const nextTotal = body.quantityTotal ?? existing.quantityTotal;

  await prisma.equipment.update({
    where: { id: req.params.id },
    data: {
      ...equipmentWriteData(body, existing),
      quantityTotal: nextTotal
    }
  });

  if (image?.base64Data && image?.filename && image?.mimeType) {
    await uploadEquipmentImage({
      clubId: existing.clubId,
      uploadedById: req.user.id,
      equipmentId: existing.id,
      image
    });
  }

  const updated = (await listEquipmentRows()).find((row) => row.id === req.params.id);
  res.json(updated);
});

router.delete("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const existing = await prisma.equipment.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: "Equipment not found" });

  const hasCommitted = await equipmentHasCommittedAddons(existing.id);
  if (hasCommitted) {
    await prisma.equipment.update({
      where: { id: existing.id },
      data: { status: "INACTIVE" }
    });
    return res.json({ code: "EQUIPMENT_SOFT_DISABLED" });
  }

  await prisma.equipment.delete({ where: { id: existing.id } });
  res.status(204).send();
});

router.post("/reserve", requireAuth, (_req, res) => {
  res.status(410).json({
    error: "Manual equipment reserve is deprecated. Stock is managed via booking add-ons.",
    code: "EQUIPMENT_RESERVE_DEPRECATED"
  });
});

router.post("/release/:reservationId", requireRole(["CLUB_ADMIN"]), (_req, res) => {
  res.status(410).json({
    error: "Manual equipment release is deprecated. Stock is derived from booking time windows.",
    code: "EQUIPMENT_RELEASE_DEPRECATED"
  });
});

export default router;
