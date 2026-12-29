import { PrismaClient } from "../../src/generated/prisma/index.js";
import { decodeAdminPermissions, encodeAdminPermissions } from "../../src/utils/adminPermissionCodec.js";

const prisma = new PrismaClient();

async function main() {
  const rows = await prisma.adminPermission.findMany();
  let updated = 0;
  for (const row of rows) {
    const decoded = decodeAdminPermissions(row.permissions);
    if (decoded.pages.includes("website_content")) continue;
    if (decoded.pages.length === 0) continue;
    const encoded = encodeAdminPermissions({
      pages: [...decoded.pages, "website_content"],
      roleLabel: decoded.roleLabel
    });
    await prisma.adminPermission.update({
      where: { id: row.id },
      data: { permissions: encoded }
    });
    updated += 1;
  }
  console.log(`Updated ${updated} admin permission row(s) with website_content.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
