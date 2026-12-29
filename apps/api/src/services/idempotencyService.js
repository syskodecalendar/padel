import { prisma } from "../db.js";

/** Prisma composite unique keys cannot use null in `where` — use a stable sentinel. */
const GLOBAL_CLUB_SCOPE = "";

function normalizeClubId(clubId) {
  return clubId ?? GLOBAL_CLUB_SCOPE;
}

function serializeJson(value) {
  return JSON.parse(JSON.stringify(value, (_key, val) => (
    typeof val === "bigint" ? val.toString() : val
  )));
}

export async function getIdempotentResponse({ operation, key, clubId = null }) {
  if (!key) return null;
  return prisma.idempotencyKey.findFirst({
    where: { operation, idempotencyKey: key, clubId: normalizeClubId(clubId) }
  });
}

export async function storeIdempotentResponse({ operation, key, responseJson, statusCode = 200, clubId = null }) {
  if (!key) return;
  const scopedClubId = normalizeClubId(clubId);
  const payload = serializeJson(responseJson);
  await prisma.idempotencyKey.upsert({
    where: {
      clubId_operation_idempotencyKey: {
        clubId: scopedClubId,
        operation,
        idempotencyKey: key
      }
    },
    create: {
      operation,
      idempotencyKey: key,
      clubId: scopedClubId,
      responseJson: payload,
      statusCode
    },
    update: {
      responseJson: payload,
      statusCode
    }
  });
}
