/**
 * Upsert PRIMARY_ADMIN only (no courts / equipment / facilities).
 *
 * On server:
 *   cd /home/padeltourclub/domains/api.padeltourclub.com/public_html
 *   node prisma/scripts/upsert-primary-admin.js
 *
 * WARNING: resets password for PRIMARY_ADMIN.email to PRIMARY_ADMIN.password.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient, UserRole } from "../../src/generated/prisma/index.js";
import { PRIMARY_ADMIN } from "../seed-data.js";

const prisma = new PrismaClient();

async function main() {
  const envClubId = process.env.DEFAULT_CLUB_ID?.trim();
  const club = envClubId
    ? await prisma.club.findUnique({ where: { id: envClubId } })
    : await prisma.club.findFirst({ orderBy: { createdAt: "asc" } });

  if (!club) {
    throw new Error("No club found. Set DEFAULT_CLUB_ID or seed a club first.");
  }

  const passwordHash = await bcrypt.hash(PRIMARY_ADMIN.password, 12);

  const admin = await prisma.user.upsert({
    where: { email: PRIMARY_ADMIN.email },
    update: {
      fullName: PRIMARY_ADMIN.fullName,
      role: UserRole.CLUB_ADMIN,
      clubId: club.id,
      passwordHash
    },
    create: {
      email: PRIMARY_ADMIN.email,
      fullName: PRIMARY_ADMIN.fullName,
      role: UserRole.CLUB_ADMIN,
      clubId: club.id,
      passwordHash
    }
  });

  await prisma.adminPermission.upsert({
    where: { userId: admin.id },
    update: {
      clubId: club.id,
      status: "ACTIVE",
      permissions: PRIMARY_ADMIN.permissions
    },
    create: {
      clubId: club.id,
      userId: admin.id,
      status: "ACTIVE",
      permissions: PRIMARY_ADMIN.permissions
    }
  });

  console.log("Primary admin upserted.");
  console.log(`  email:    ${admin.email}`);
  console.log(`  password: ${PRIMARY_ADMIN.password}`);
  console.log(`  clubId:   ${club.id}`);
  console.log(`  pages:    ${PRIMARY_ADMIN.permissions.pages.join(", ")}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
