/**
 * Assign clubId to MEMBER/GUEST users that were created with clubId null
 * (common when DEFAULT_CLUB_ID was unset at registration time).
 *
 * Usage (from apps/api):
 *   node prisma/scripts/backfill-user-club-id.js
 *
 * Resolves club via DEFAULT_CLUB_ID env, else the oldest club in the DB.
 */
import "dotenv/config";
import { PrismaClient } from "../../src/generated/prisma/index.js";

const prisma = new PrismaClient();

async function resolvePrimaryClubId() {
  const envClubId = process.env.DEFAULT_CLUB_ID?.trim();
  if (envClubId) {
    const club = await prisma.club.findUnique({ where: { id: envClubId }, select: { id: true } });
    if (club) return club.id;
    console.warn(`DEFAULT_CLUB_ID=${envClubId} not found; falling back to first club.`);
  }
  const club = await prisma.club.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true }
  });
  return club?.id ?? null;
}

async function main() {
  const clubId = await resolvePrimaryClubId();
  if (!clubId) {
    throw new Error("No club found. Set DEFAULT_CLUB_ID or seed a club first.");
  }

  const orphanCount = await prisma.user.count({
    where: {
      clubId: null,
      role: { in: ["MEMBER", "GUEST"] }
    }
  });

  if (orphanCount === 0) {
    console.log(`No null-club MEMBER/GUEST users to backfill. Primary club=${clubId}`);
    return;
  }

  const result = await prisma.user.updateMany({
    where: {
      clubId: null,
      role: { in: ["MEMBER", "GUEST"] }
    },
    data: { clubId }
  });

  console.log(`Backfilled clubId=${clubId} on ${result.count} MEMBER/GUEST user(s) (matched ${orphanCount}).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
