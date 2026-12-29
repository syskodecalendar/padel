import "dotenv/config";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import { PrismaClient, UserRole } from "../../src/generated/prisma/index.js";
import { putCourtPricing } from "../../src/services/courtPricingService.js";
import {
  ALLOWED_DURATION_MINUTES,
  BOOKING_RULE,
  CLUB,
  COURT_DEFINITIONS,
  CURRENCY_CODE,
  PRIMARY_ADMIN
} from "../seed-data.js";

const prisma = new PrismaClient();

async function ensureClub(client) {
  const envClubId = process.env.DEFAULT_CLUB_ID?.trim();
  let club = envClubId ? await client.club.findUnique({ where: { id: envClubId } }) : null;
  if (!club) {
    club = await client.club.findFirst({ where: { name: CLUB.name } });
  }

  if (club) {
    club = await client.club.update({
      where: { id: club.id },
      data: {
        name: CLUB.name,
        timezone: CLUB.timezone,
        currencyCode: CLUB.currencyCode
      }
    });
  } else {
    club = await client.club.create({
      data: {
        name: CLUB.name,
        timezone: CLUB.timezone,
        currencyCode: CLUB.currencyCode
      }
    });
  }

  await client.clubSettings.upsert({
    where: { clubId: club.id },
    update: {
      timezone: CLUB.timezone,
      currencyCode: CLUB.currencyCode,
      leadTimeMinutes: CLUB.settings.leadTimeMinutes,
      cancellationCutoffMinutes: CLUB.settings.cancellationCutoffMinutes,
      maxActiveBookingsPerMember: CLUB.settings.maxActiveBookingsPerMember,
      autoConfirmBookings: CLUB.settings.autoConfirmBookings,
      taxRateBps: CLUB.settings.taxRateBps,
      metadata: CLUB.settings.metadata
    },
    create: {
      clubId: club.id,
      timezone: CLUB.timezone,
      currencyCode: CLUB.currencyCode,
      leadTimeMinutes: CLUB.settings.leadTimeMinutes,
      cancellationCutoffMinutes: CLUB.settings.cancellationCutoffMinutes,
      maxActiveBookingsPerMember: CLUB.settings.maxActiveBookingsPerMember,
      autoConfirmBookings: CLUB.settings.autoConfirmBookings,
      taxRateBps: CLUB.settings.taxRateBps,
      metadata: CLUB.settings.metadata
    }
  });

  return club;
}

async function ensureAdmin(client, clubId) {
  const passwordHash = await bcrypt.hash(PRIMARY_ADMIN.password, 12);
  const admin = await client.user.upsert({
    where: { email: PRIMARY_ADMIN.email },
    update: {
      fullName: PRIMARY_ADMIN.fullName,
      role: UserRole.CLUB_ADMIN,
      clubId,
      passwordHash
    },
    create: {
      email: PRIMARY_ADMIN.email,
      fullName: PRIMARY_ADMIN.fullName,
      role: UserRole.CLUB_ADMIN,
      clubId,
      passwordHash
    }
  });

  await client.adminPermission.upsert({
    where: { userId: admin.id },
    update: {
      clubId,
      status: "ACTIVE",
      permissions: PRIMARY_ADMIN.permissions
    },
    create: {
      clubId,
      userId: admin.id,
      status: "ACTIVE",
      permissions: PRIMARY_ADMIN.permissions
    }
  });

  return admin;
}

async function seedCourt(client, { clubId, definition }) {
  const existing = await client.court.findFirst({
    where: { clubId, name: definition.name }
  });

  const basePrice = Number(definition.basePriceMinor) / 100;

  const court = existing
    ? await client.court.update({
        where: { id: existing.id },
        data: {
          surface: definition.surface,
          isIndoor: true,
          isActive: true,
          basePrice,
          basePriceMinor: definition.basePriceMinor,
          currencyCode: CURRENCY_CODE,
          pricingMode: "DURATION_TIER",
          allowedDurationMinutes: ALLOWED_DURATION_MINUTES,
          rules: {
            facilities: definition.facilities,
            operationalStatus: "Active",
            images: []
          }
        }
      })
    : await client.court.create({
        data: {
          clubId,
          name: definition.name,
          surface: definition.surface,
          isIndoor: true,
          isActive: true,
          basePrice,
          basePriceMinor: definition.basePriceMinor,
          currencyCode: CURRENCY_CODE,
          pricingMode: "DURATION_TIER",
          allowedDurationMinutes: ALLOWED_DURATION_MINUTES,
          rules: {
            facilities: definition.facilities,
            operationalStatus: "Active",
            images: []
          },
          bookingRule: { create: BOOKING_RULE }
        }
      });

  if (!existing) {
    await client.bookingRule.upsert({
      where: { courtId: court.id },
      create: { courtId: court.id, ...BOOKING_RULE },
      update: BOOKING_RULE
    });
  } else {
    await client.bookingRule.upsert({
      where: { courtId: court.id },
      create: { courtId: court.id, ...BOOKING_RULE },
      update: BOOKING_RULE
    });
  }

  await putCourtPricing(
    court.id,
    { bands: definition.rateBands, allowedDurationMinutes: ALLOWED_DURATION_MINUTES },
    { syncSchedule: true }
  );

  return court;
}

export async function seedIndoorCourts(client = prisma) {
  const club = await ensureClub(client);
  const admin = await ensureAdmin(client, club.id);

  const courts = [];
  for (const definition of COURT_DEFINITIONS) {
    courts.push(await seedCourt(client, { clubId: club.id, definition }));
  }

  return { club, admin, courts };
}

async function main() {
  const { club, admin, courts } = await seedIndoorCourts();
  console.log(`Club: ${club.name} (${club.id})`);
  console.log(`Admin: ${admin.email} / ${PRIMARY_ADMIN.password}`);
  console.log(`Courts: ${courts.map((c) => c.name).join(", ")}`);
  console.log(`Set DEFAULT_CLUB_ID=${club.id} in apps/api/.env if needed.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
    .catch((error) => {
      console.error(error);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
