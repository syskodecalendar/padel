import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { createRouter } from "../createRouter.js";
import { fileUploadSchema } from "@padel/shared-types";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { HttpError } from "../errors/httpError.js";
import { parseOrThrow } from "../utils/parseRequest.js";
import {
  buildStorageKey,
  getUploadRoot,
  resolveUploadPath
} from "../utils/uploadPathSafety.js";
import { validateUploadPayload } from "../utils/uploadValidation.js";

const router = createRouter();
const uploadRoot = getUploadRoot();

function getClubId(req) {
  return req.user?.clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
}

router.post("/upload", requireAuth, async (req, res) => {
  const { filename, mimeType, base64Data, ownerType, ownerId, purpose, visibility } = parseOrThrow(
    fileUploadSchema,
    req.body ?? {}
  );

  const { buffer, safeName } = validateUploadPayload({ filename, mimeType, base64Data });

  const checksum = crypto.createHash("sha256").update(buffer).digest("hex");
  const storageKey = buildStorageKey(ownerType, ownerId, safeName);
  const absPath = resolveUploadPath(storageKey, uploadRoot);

  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, buffer);

  const file = await prisma.fileAsset.create({
    data: {
      clubId: getClubId(req),
      uploadedById: req.user.id,
      ownerType,
      ownerId,
      purpose: purpose ?? null,
      mimeType,
      sizeBytes: buffer.length,
      checksum,
      storageKey,
      originalName: safeName,
      visibility: visibility ?? "PRIVATE"
    }
  });

  if (ownerType === "USER_AVATAR" && ownerId === req.user.id) {
    await prisma.user.update({
      where: { id: req.user.id },
      data: { avatarFileId: file.id }
    });
  }

  res.status(201).json({
    id: file.id,
    ownerType: file.ownerType,
    ownerId: file.ownerId,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    storageKey: file.storageKey
  });
});

router.get("/:id", requireAuth, async (req, res) => {
  const file = await prisma.fileAsset.findUnique({ where: { id: req.params.id } });
  if (!file || file.deletedAt) return res.status(404).json({ error: "File not found" });
  if (req.user.role !== "CLUB_ADMIN" && file.uploadedById && file.uploadedById !== req.user.id) {
    return res.status(403).json({ error: "Forbidden" });
  }
  res.json(file);
});

async function canReadFileContent(req, file) {
  if (!file || file.deletedAt) return false;
  if (req.user?.role === "CLUB_ADMIN") return true;
  if (file.ownerType === "COURT_IMAGE") {
    const court = await prisma.court.findUnique({ where: { id: file.ownerId } });
    if (!court?.isActive) return false;
    const rules = court.rules && typeof court.rules === "object" && !Array.isArray(court.rules)
      ? court.rules
      : {};
    const imageIds = Array.isArray(rules.images) ? rules.images.map(String) : [];
    return imageIds.includes(file.id);
  }
  if (file.ownerType === "EQUIPMENT_IMAGE") {
    const equipment = await prisma.equipment.findUnique({ where: { id: file.ownerId } });
    return equipment?.status === "ACTIVE";
  }
  if (file.ownerType === "ABOUT_FACILITY_IMAGE") {
    const item = await prisma.aboutFacilityItem.findUnique({ where: { id: file.ownerId } });
    // Linked facility images are readable by URL (admin img tags are cross-origin without cookies).
    // The public About API only exposes published items; file ids are unguessable UUIDs.
    return Boolean(item?.imageFileId === file.id);
  }
  if (file.ownerType === "USER_AVATAR") {
    const linked = await prisma.user.findFirst({
      where: { avatarFileId: file.id },
      select: { id: true }
    });
    // Active profile avatars are readable by URL (img tags omit X-Auth-Portal / cookies may not attach).
    return Boolean(linked);
  }
  if (!req.user) return false;
  if (!file.uploadedById || file.uploadedById === req.user.id) return true;
  return false;
}

router.get("/:id/content", async (req, res) => {
  const file = await prisma.fileAsset.findUnique({ where: { id: req.params.id } });
  if (!file || file.deletedAt) return res.status(404).json({ error: "File not found" });
  if (!(await canReadFileContent(req, file))) {
    return res.status(403).json({ error: "Forbidden" });
  }
  let absPath;
  try {
    absPath = resolveUploadPath(file.storageKey, uploadRoot);
  } catch {
    return res.status(404).json({ error: "File content not found" });
  }
  const content = await fs.readFile(absPath).catch(() => null);
  if (!content) return res.status(404).json({ error: "File content not found" });
  res.setHeader("content-type", file.mimeType);
  const cacheControl =
    file.ownerType === "ABOUT_FACILITY_IMAGE" || file.ownerType === "COURT_IMAGE" || file.ownerType === "EQUIPMENT_IMAGE"
      ? "public, max-age=3600"
      : "private, max-age=300";
  res.setHeader("cache-control", cacheControl);
  return res.send(content);
});

router.delete("/:id", requireAuth, async (req, res) => {
  const file = await prisma.fileAsset.findUnique({ where: { id: req.params.id } });
  if (!file || file.deletedAt) return res.status(404).json({ error: "File not found" });
  if (req.user.role !== "CLUB_ADMIN" && file.uploadedById && file.uploadedById !== req.user.id) {
    return res.status(403).json({ error: "Forbidden" });
  }
  await prisma.fileAsset.update({
    where: { id: file.id },
    data: { deletedAt: new Date() }
  });
  res.status(204).send();
});

router.post("/cleanup/orphans", requireRole(["CLUB_ADMIN"]), async (_req, res) => {
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const orphans = await prisma.fileAsset.findMany({
    where: {
      deletedAt: { not: null },
      createdAt: { lte: cutoff }
    }
  });
  let deleted = 0;
  for (const file of orphans) {
    try {
      const absPath = resolveUploadPath(file.storageKey, uploadRoot);
      await fs.rm(absPath, { force: true });
    } catch {
      // Skip files with unsafe or missing storage keys
    }
    await prisma.fileAsset.delete({ where: { id: file.id } });
    deleted += 1;
  }
  res.json({ deleted });
});

export default router;
