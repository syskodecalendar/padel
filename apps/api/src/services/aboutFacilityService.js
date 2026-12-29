import { prisma } from "../db.js";

export function getDefaultClubId() {
  const value = process.env.DEFAULT_CLUB_ID?.trim();
  return value || null;
}

export async function resolvePublicClubId() {
  const defaultClubId = getDefaultClubId();
  if (defaultClubId) return defaultClubId;
  const club = await prisma.club.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true }
  });
  return club?.id ?? null;
}

export function getScopedClubIds(req) {
  return [...new Set([req.user?.clubId ?? null, getDefaultClubId()].filter(Boolean))];
}

export function assertClubAccess(req, item) {
  const scopeIds = getScopedClubIds(req);
  if (scopeIds.length === 0) return true;
  return scopeIds.includes(item.clubId);
}

export async function resolveAdminClubId(req) {
  const scoped = getScopedClubIds(req);
  if (scoped.length === 1) return scoped[0];
  if (scoped.length > 1 && req.user?.clubId) return req.user.clubId;
  return resolvePublicClubId();
}

export function buildImageUrl(imageFileId) {
  if (!imageFileId) return null;
  const base = process.env.API_PUBLIC_URL?.trim() || "";
  const path = `/api/files/${encodeURIComponent(imageFileId)}/content`;
  return base ? `${base.replace(/\/$/, "")}${path}` : path;
}

export function serializeAboutFacilityItem(item, { includeImageUrl = false } = {}) {
  const row = {
    id: item.id,
    clubId: item.clubId,
    title: item.title,
    description: item.description,
    imageFileId: item.imageFileId,
    sortOrder: item.sortOrder,
    isPublished: item.isPublished,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt
  };
  if (includeImageUrl) {
    row.imageUrl = buildImageUrl(item.imageFileId);
  }
  return row;
}

export async function nextSortOrder(clubId) {
  const max = await prisma.aboutFacilityItem.aggregate({
    where: { clubId },
    _max: { sortOrder: true }
  });
  return (max._max.sortOrder ?? -1) + 1;
}
