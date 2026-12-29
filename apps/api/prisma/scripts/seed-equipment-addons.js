import "dotenv/config";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "../../src/generated/prisma/index.js";
import { CURRENCY_CODE, EQUIPMENT_DEFINITIONS } from "../seed-data.js";
import { seedIndoorCourts } from "./seed-indoor-courts.js";

const prisma = new PrismaClient();

export async function seedEquipmentAddons(client = prisma, { clubId } = {}) {
  const resolvedClubId = clubId ?? (await seedIndoorCourts(client)).club.id;
  const rows = [];

  for (const definition of EQUIPMENT_DEFINITIONS) {
    const existing = await client.equipment.findFirst({
      where: { clubId: resolvedClubId, code: definition.code }
    });

    const data = {
      clubId: resolvedClubId,
      code: definition.code,
      name: definition.name,
      quantityTotal: definition.quantityTotal,
      quantityReserved: existing?.quantityReserved ?? 0,
      sessionRateMinor: definition.sessionRateMinor,
      currencyCode: CURRENCY_CODE,
      status: definition.status,
      condition: "GOOD",
      lowStockThreshold: definition.lowStockThreshold,
      notes: definition.notes
    };

    const row = existing
      ? await client.equipment.update({ where: { id: existing.id }, data })
      : await client.equipment.create({ data });
    rows.push(row);
  }

  return { clubId: resolvedClubId, equipment: rows };
}

async function main() {
  const { clubId, equipment } = await seedEquipmentAddons();
  console.log(`Seeded ${equipment.length} equipment add-ons for club ${clubId}.`);
  for (const row of equipment) {
    console.log(`- ${row.code}: ${row.name} (${row.status}, qty ${row.quantityTotal})`);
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
