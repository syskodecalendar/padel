import "dotenv/config";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "../../src/generated/prisma/index.js";
import { ABOUT_FACILITY_DEFINITIONS } from "../seed-data.js";
import { seedIndoorCourts } from "./seed-indoor-courts.js";

const prisma = new PrismaClient();

export async function seedAboutFacilities(client = prisma, { clubId } = {}) {
  const resolvedClubId = clubId ?? (await seedIndoorCourts(client)).club.id;
  const rows = [];

  for (const definition of ABOUT_FACILITY_DEFINITIONS) {
    const existing = await client.aboutFacilityItem.findFirst({
      where: { clubId: resolvedClubId, title: definition.title }
    });

    const data = {
      clubId: resolvedClubId,
      title: definition.title,
      description: definition.description,
      sortOrder: definition.sortOrder,
      isPublished: true
    };

    const row = existing
      ? await client.aboutFacilityItem.update({ where: { id: existing.id }, data })
      : await client.aboutFacilityItem.create({ data });
    rows.push(row);
  }

  return { clubId: resolvedClubId, facilities: rows };
}

async function main() {
  const { clubId, facilities } = await seedAboutFacilities();
  console.log(`Seeded ${facilities.length} about facility items for club ${clubId}.`);
  for (const row of facilities) {
    console.log(`- ${row.sortOrder}. ${row.title}`);
  }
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
