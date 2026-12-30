import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../../db.js";
import { HttpError } from "../../errors/httpError.js";
import { decodeAdminPermissions, isFullAdminRole } from "../../utils/adminPermissionCodec.js";

export const fail = (status, code, message) => { throw new HttpError(status, message, code); };
export function check(condition, code, message, status = 409) { if (!condition) fail(status, code, message); }
export const opaqueCode = prefix => `${prefix}-${randomBytes(10).toString("hex").toUpperCase()}`;
export const requestHash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export function requireGrowth(req, res, next) {
  if (process.env.APP_PROFILE !== "render-staging" && process.env.LOCAL_ISOLATED !== "true" && process.env.NODE_ENV !== "test") {
    return next("router");
  }
  next();
}

export function requireGrowthPage(page) {
  return (req, _res, next) => {
    if (!req.user) return next(HttpError.unauthorized("Authentication required"));
    if (req.user.role !== "CLUB_ADMIN" || req.user.adminPermission?.status === "INACTIVE") return next(HttpError.forbidden("Active staff access required"));
    const permission = req.user.adminPermission;
    const decoded = decodeAdminPermissions(permission?.permissions);
    const owner = !permission || isFullAdminRole(decoded.roleLabel);
    if (!owner && !decoded.pages?.includes(page)) return next(HttpError.forbidden("This section is not assigned to your account", "SECTION_DENIED"));
    req.growthOwner = owner;
    next();
  };
}

export async function clubFor(req) {
  if (req.user) {
    check(req.user.clubId, "CLUB_REQUIRED", "Your account must belong to a club", 403);
    return req.user.clubId;
  }
  const id = req.query.clubId || process.env.DEFAULT_CLUB_ID;
  if (id) {
    const club = await prisma.club.findUnique({ where: { id: String(id) }, select: { id: true } });
    check(club, "CLUB_NOT_FOUND", "Club not found", 404);
    return club.id;
  }
  const clubs = await prisma.club.findMany({ select: { id: true }, take: 2 });
  check(clubs.length === 1, "CLUB_REQUIRED", "Specify clubId", 400);
  return clubs[0].id;
}

// Serialize growth mutations per club. PostgreSQL court triggers additionally
// protect scheduling races against ordinary booking transactions.
export async function growthTx(clubId, work) {
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'growth:' + clubId}, 0))`;
    return work(tx);
  }, { maxWait: 10000, timeout: 20000 });
}

export async function audit(tx, actor, clubId, action, entityType, entityId, payload = {}) {
  await tx.auditLog.create({ data: { userId: actor?.id ?? null, clubId, action, entityType, entityId, payload } });
}
export async function notifyUsers(tx, clubId, userIds, subject, message, metadata = {}) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (ids.length) await tx.notification.createMany({ data: ids.map(userId => ({ clubId, userId, channel: "IN_APP", subject, message, metadata })) });
}
export function idempotencyKey(req) {
  const key = req.get("X-Idempotency-Key");
  check(typeof key === "string" && /^[a-zA-Z0-9_-]{8,100}$/.test(key), "IDEMPOTENCY_KEY_REQUIRED", "Send a unique X-Idempotency-Key (8–100 letters, digits, hyphens or underscores)", 400);
  return key;
}
export function expectVersion(row, version) {
  check(row.version === version, "VERSION_CONFLICT", "This record changed. Refresh before saving.");
}
export function pageArgs(query) {
  const take = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 30));
  return { take: take + 1, ...(query.cursor ? { cursor: { id: String(query.cursor) }, skip: 1 } : {}) };
}
export function pageResult(rows, query) {
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 30));
  return { data: rows.slice(0, limit), meta: { nextCursor: rows.length > limit ? rows[limit - 1].id : null } };
}
