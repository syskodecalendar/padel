import fs from "fs/promises";
import { prisma } from "../db.js";
import { HttpError } from "../errors/httpError.js";
import { getUploadRoot, resolveUploadPath } from "../utils/uploadPathSafety.js";

const uploadRoot = getUploadRoot();

function imageIdsFromRules(rules) {
  if (!rules || typeof rules !== "object" || Array.isArray(rules)) return [];
  if (!Array.isArray(rules.images)) return [];
  return rules.images.map(String).filter(Boolean);
}

async function removeStoredFiles(files) {
  for (const file of files) {
    if (!file?.storageKey) continue;
    try {
      const absPath = resolveUploadPath(file.storageKey, uploadRoot);
      await fs.rm(absPath, { force: true });
    } catch {
      // Skip files with unsafe storage keys
    }
  }
}

/**
 * Deletes a court or soft-disables it when future bookings exist.
 * Hard delete removes booking history and related rows for that court first.
 */
export async function deleteCourtById(courtId) {
  const court = await prisma.court.findUnique({
    where: { id: courtId },
    select: { id: true, name: true, rules: true, clubId: true, isActive: true }
  });
  if (!court) {
    throw HttpError.notFound("Court not found", "COURT_NOT_FOUND");
  }

  const now = new Date();
  const futureConfirmed = await prisma.booking.count({
    where: {
      courtId,
      status: "CONFIRMED",
      startTime: { gte: now }
    }
  });

  if (futureConfirmed > 0) {
    await prisma.court.update({
      where: { id: courtId },
      data: { isActive: false }
    });
    return {
      mode: "soft",
      code: "COURT_SOFT_DISABLED",
      message: "Court has upcoming bookings and was marked inactive instead of deleted.",
      courtId,
      name: court.name
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const bookings = await tx.booking.findMany({
        where: { courtId },
        select: { id: true }
      });
      const bookingIds = bookings.map((b) => b.id);

      if (bookingIds.length) {
        await tx.booking.deleteMany({ where: { id: { in: bookingIds } } });
      }

      const imageIds = imageIdsFromRules(court.rules);
      const imageAssets = await tx.fileAsset.findMany({
        where: {
          OR: [
            { ownerType: "COURT_IMAGE", ownerId: courtId },
            ...(imageIds.length ? [{ id: { in: imageIds } }] : [])
          ]
        }
      });

      if (imageAssets.length) {
        await removeStoredFiles(imageAssets);
        await tx.fileAsset.deleteMany({
          where: { id: { in: imageAssets.map((file) => file.id) } }
        });
      }

      await tx.coachAvailability.updateMany({
        where: { courtId },
        data: { courtId: null }
      });

      await tx.court.delete({ where: { id: courtId } });
    });
  } catch (cause) {
    throw HttpError.conflict("Unable to delete court due to linked records", "COURT_DELETE_BLOCKED", {
      cause
    });
  }

  return {
    mode: "hard",
    code: "COURT_DELETED",
    message: "Court removed successfully.",
    courtId,
    name: court.name
  };
}
