import { prisma } from "../db.js";
import { HttpError } from "../errors/httpError.js";

/** Normalize court names for case-insensitive duplicate checks within a club. */
export function normalizeCourtName(name) {
  return String(name ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * @param {{ clubId: string | null; name: string; excludeCourtId?: string }}
 */
export async function assertCourtNameAvailable({ clubId, name, excludeCourtId }) {
  const normalized = normalizeCourtName(name);
  if (!normalized) {
    throw HttpError.badRequest("Court name is required", "VALIDATION_ERROR");
  }

  const courts = await prisma.court.findMany({
    where: {
      clubId: clubId ?? null,
      ...(excludeCourtId ? { NOT: { id: excludeCourtId } } : {})
    },
    select: { id: true, name: true }
  });

  const duplicate = courts.find((court) => normalizeCourtName(court.name) === normalized);
  if (duplicate) {
    throw HttpError.conflict(
      `A court named "${duplicate.name}" already exists`,
      "COURT_NAME_EXISTS",
      { existingCourtId: duplicate.id }
    );
  }
}
