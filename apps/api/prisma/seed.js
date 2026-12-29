import { PrismaClient } from "../src/generated/prisma/index.js";
import { seedAboutFacilities } from "./scripts/seed-about-facilities.js";
import { seedEquipmentAddons } from "./scripts/seed-equipment-addons.js";
import { seedIndoorCourts } from "./scripts/seed-indoor-courts.js";
import { PRIMARY_ADMIN } from "./seed-data.js";

const prisma = new PrismaClient();

async function main() {
  const { club, admin, courts } = await seedIndoorCourts(prisma);
  const { equipment } = await seedEquipmentAddons(prisma, { clubId: club.id });
  const { facilities } = await seedAboutFacilities(prisma, { clubId: club.id });

  console.log("");
  console.log("=== Seed complete ===");
  console.log(`Club: ${club.name} (${club.id})`);
  console.log(`Admin: ${admin.email} / ${PRIMARY_ADMIN.password}`);
  console.log(`Courts (${courts.length}): ${courts.map((c) => c.name).join(", ")}`);
  console.log(`Equipment (${equipment.length}): ${equipment.map((e) => `${e.code} (${e.status})`).join(", ")}`);
  console.log(`About facilities (${facilities.length}): ${facilities.map((f) => f.title).join(", ")}`);
  console.log(`DEFAULT_CLUB_ID=${club.id}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
