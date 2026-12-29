import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { prisma } from "../db.js";
import { buildStorageKey, getUploadRoot, resolveUploadPath } from "../utils/uploadPathSafety.js";
import { validateUploadPayload } from "../utils/uploadValidation.js";

const uploadRoot = getUploadRoot();

/**
 * Persist a base64 file inline (same rules as POST /files/upload).
 */
export async function createFileAssetFromBase64({
  clubId,
  uploadedById,
  ownerType,
  ownerId,
  filename,
  mimeType,
  base64Data,
  purpose = null,
  visibility = "PRIVATE"
}) {
  const { buffer, safeName, mimeType: validatedMime } = validateUploadPayload({
    filename,
    mimeType,
    base64Data
  });

  const checksum = crypto.createHash("sha256").update(buffer).digest("hex");
  const storageKey = buildStorageKey(ownerType, ownerId, safeName);
  const absPath = resolveUploadPath(storageKey, uploadRoot);

  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, buffer);

  return prisma.fileAsset.create({
    data: {
      clubId,
      uploadedById,
      ownerType,
      ownerId,
      purpose,
      mimeType: validatedMime,
      sizeBytes: buffer.length,
      checksum,
      storageKey,
      originalName: safeName,
      visibility
    }
  });
}

export async function uploadCourtImages({ clubId, uploadedById, courtId, images = [] }) {
  const ids = [];
  for (const img of images) {
    if (!img?.base64Data || !img?.filename || !img?.mimeType) continue;
    const file = await createFileAssetFromBase64({
      clubId,
      uploadedById,
      ownerType: "COURT_IMAGE",
      ownerId: courtId,
      filename: img.filename,
      mimeType: img.mimeType,
      base64Data: img.base64Data,
      purpose: img.purpose ?? "gallery",
      visibility: img.visibility ?? "PRIVATE"
    });
    ids.push(file.id);
  }
  return ids;
}

export async function uploadAboutFacilityImage({ clubId, uploadedById, itemId, image }) {
  if (!image?.base64Data) return null;
  const file = await createFileAssetFromBase64({
    clubId,
    uploadedById,
    ownerType: "ABOUT_FACILITY_IMAGE",
    ownerId: itemId,
    filename: image.filename,
    mimeType: image.mimeType,
    base64Data: image.base64Data,
    purpose: image.purpose ?? "facility-card",
    visibility: image.visibility ?? "PRIVATE"
  });
  return file.id;
}

export async function uploadEquipmentImage({ clubId, uploadedById, equipmentId, image }) {
  if (!image?.base64Data) return null;
  const file = await createFileAssetFromBase64({
    clubId,
    uploadedById,
    ownerType: "EQUIPMENT_IMAGE",
    ownerId: equipmentId,
    filename: image.filename,
    mimeType: image.mimeType,
    base64Data: image.base64Data,
    purpose: image.purpose ?? "equipment",
    visibility: image.visibility ?? "PRIVATE"
  });
  return file.id;
}
