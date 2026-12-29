import { prisma } from "../db.js";

/**
 * @param {object} params
 * @param {string} [params.userId]
 * @param {string} [params.clubId]
 * @param {string} params.action
 * @param {string} params.entityType
 * @param {string} [params.entityId]
 * @param {object} [params.payload] — prefer { before, after, meta, role, ip }
 */
export async function writeAuditLog({ userId, clubId, action, entityType, entityId, payload }) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: userId ?? null,
        clubId: clubId ?? null,
        action,
        entityType,
        entityId: entityId ?? null,
        payload: payload ?? {}
      }
    });
  } catch {
    // Ignore audit failures to avoid breaking primary business flow.
  }
}
