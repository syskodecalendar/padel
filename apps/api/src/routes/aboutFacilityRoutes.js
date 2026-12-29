import { createRouter } from "../createRouter.js";
import {
  aboutFacilityCreateSchema,
  aboutFacilityPatchSchema,
  aboutFacilityReorderSchema
} from "@padel/shared-types";
import { prisma } from "../db.js";
import { requireRole } from "../middleware/auth.js";
import { writeAuditLog } from "../services/auditService.js";
import {
  assertClubAccess,
  nextSortOrder,
  resolveAdminClubId,
  resolvePublicClubId,
  serializeAboutFacilityItem
} from "../services/aboutFacilityService.js";
import { uploadAboutFacilityImage } from "../services/uploadInlineFileService.js";

const router = createRouter();

router.get("/", async (_req, res) => {
  const clubId = await resolvePublicClubId();
  if (!clubId) return res.json([]);

  const items = await prisma.aboutFacilityItem.findMany({
    where: { clubId, isPublished: true },
    orderBy: { sortOrder: "asc" }
  });

  res.json(items.map((item) => serializeAboutFacilityItem(item, { includeImageUrl: true })));
});

router.get("/admin", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const clubId = await resolveAdminClubId(req);
  if (!clubId) return res.json([]);

  const items = await prisma.aboutFacilityItem.findMany({
    where: { clubId },
    orderBy: { sortOrder: "asc" }
  });

  res.json(items.map((item) => serializeAboutFacilityItem(item)));
});

router.post("/", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const { image, ...rest } = req.body ?? {};
  const parsed = aboutFacilityCreateSchema.safeParse(rest);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const clubId = await resolveAdminClubId(req);
  if (!clubId) return res.status(400).json({ error: "Club context missing" });

  const sortOrder = await nextSortOrder(clubId);
  let item = await prisma.aboutFacilityItem.create({
    data: {
      clubId,
      title: parsed.data.title,
      description: parsed.data.description,
      isPublished: parsed.data.isPublished ?? true,
      sortOrder
    }
  });

  if (image?.base64Data && image?.filename && image?.mimeType) {
    const fileId = await uploadAboutFacilityImage({
      clubId,
      uploadedById: req.user.id,
      itemId: item.id,
      image
    });
    if (fileId) {
      item = await prisma.aboutFacilityItem.update({
        where: { id: item.id },
        data: { imageFileId: fileId }
      });
    }
  }

  await writeAuditLog({
    userId: req.user.id,
    action: "CREATE",
    entityType: "AboutFacilityItem",
    entityId: item.id
  });

  res.status(201).json(serializeAboutFacilityItem(item));
});

router.put("/reorder", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const parsed = aboutFacilityReorderSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const clubId = await resolveAdminClubId(req);
  if (!clubId) return res.status(400).json({ error: "Club context missing" });

  const existing = await prisma.aboutFacilityItem.findMany({
    where: { clubId },
    select: { id: true }
  });
  const existingIds = new Set(existing.map((row) => row.id));
  const orderedIds = parsed.data.orderedIds;

  if (orderedIds.length !== existing.length || orderedIds.some((id) => !existingIds.has(id))) {
    return res.status(400).json({ error: "orderedIds must include every facility item for this club exactly once" });
  }

  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.aboutFacilityItem.update({
        where: { id },
        data: { sortOrder: index }
      })
    )
  );

  const items = await prisma.aboutFacilityItem.findMany({
    where: { clubId },
    orderBy: { sortOrder: "asc" }
  });

  res.json(items.map((item) => serializeAboutFacilityItem(item)));
});

router.patch("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const { image, ...rest } = req.body ?? {};
  const parsed = aboutFacilityPatchSchema.safeParse(rest);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const existing = await prisma.aboutFacilityItem.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: "Facility item not found" });
  if (!assertClubAccess(req, existing)) return res.status(403).json({ error: "Forbidden" });

  const data = {};
  if (parsed.data.title !== undefined) data.title = parsed.data.title;
  if (parsed.data.description !== undefined) data.description = parsed.data.description;
  if (parsed.data.imageFileId !== undefined) data.imageFileId = parsed.data.imageFileId;
  if (parsed.data.isPublished !== undefined) data.isPublished = parsed.data.isPublished;
  if (parsed.data.sortOrder !== undefined) data.sortOrder = parsed.data.sortOrder;

  if (image?.base64Data && image?.filename && image?.mimeType) {
    const fileId = await uploadAboutFacilityImage({
      clubId: existing.clubId,
      uploadedById: req.user.id,
      itemId: existing.id,
      image
    });
    if (fileId) data.imageFileId = fileId;
  }

  const updated = await prisma.aboutFacilityItem.update({
    where: { id: existing.id },
    data
  });

  await writeAuditLog({
    userId: req.user.id,
    action: "UPDATE",
    entityType: "AboutFacilityItem",
    entityId: updated.id
  });

  res.json(serializeAboutFacilityItem(updated));
});

router.delete("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const existing = await prisma.aboutFacilityItem.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: "Facility item not found" });
  if (!assertClubAccess(req, existing)) return res.status(403).json({ error: "Forbidden" });

  if (existing.imageFileId) {
    await prisma.fileAsset.updateMany({
      where: { id: existing.imageFileId, deletedAt: null },
      data: { deletedAt: new Date() }
    });
  }

  await prisma.aboutFacilityItem.delete({ where: { id: existing.id } });

  await writeAuditLog({
    userId: req.user.id,
    action: "DELETE",
    entityType: "AboutFacilityItem",
    entityId: existing.id
  });

  res.status(204).send();
});

export default router;
