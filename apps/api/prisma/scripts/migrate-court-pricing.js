/**
 * One-time migration: seed duration-tier pricing and 10:00–00:00 schedules for all courts.
 * Run: node prisma/scripts/migrate-court-pricing.js
 */
import "dotenv/config";
import { PrismaClient } from "../../src/generated/prisma/index.js";
import { seedDefaultCourtPricing } from "../../src/services/courtPricingService.js";

const prisma = new PrismaClient();

async function main() {
  const courts = await prisma.court.findMany({ select: { id: true, name: true } });
  console.log(`Migrating ${courts.length} courts to duration-tier pricing…`);
  for (const court of courts) {
    await seedDefaultCourtPricing(court.id, { syncSchedule: true });
    console.log(`  ✓ ${court.name}`);
  }
  console.log("Done.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
