import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "../../src/generated/prisma/index.js";

const prisma = new PrismaClient();
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(scriptDir, "../..");
const uploadRoot = path.resolve(apiRoot, process.env.UPLOAD_ROOT_DIR ?? "uploads");

function imageIdsFromRules(rules) {
  if (!rules || typeof rules !== "object" || Array.isArray(rules)) return [];
  if (!Array.isArray(rules.images)) return [];
  return rules.images.map(String).filter(Boolean);
}

function parseClubIdArg(argv) {
  for (const arg of argv) {
    if (arg.startsWith("--club-id=")) {
      return arg.slice("--club-id=".length).trim() || undefined;
    }
  }
  return undefined;
}

async function removeStoredFiles(files) {
  for (const file of files) {
    if (!file.storageKey) continue;
    await fs.rm(path.join(uploadRoot, file.storageKey), { force: true });
  }
}

export async function deleteAllCourts(client = prisma, { clubId } = {}) {
  const where = clubId ? { clubId } : {};
  const courts = await client.court.findMany({
    where,
    select: { id: true, name: true, rules: true, clubId: true }
  });

  if (courts.length === 0) {
    return { courtsDeleted: 0, bookingsDeleted: 0, filesDeleted: 0, remainingCourts: [] };
  }

  const courtIds = courts.map((court) => court.id);
  const imageIds = courts.flatMap((court) => imageIdsFromRules(court.rules));

  const bookingsDeleted = await client.booking.deleteMany({
    where: { courtId: { in: courtIds } }
  });

  const imageAssets = await client.fileAsset.findMany({
    where: {
      OR: [
        { ownerType: "COURT_IMAGE", ownerId: { in: courtIds } },
        ...(imageIds.length ? [{ id: { in: imageIds } }] : [])
      ]
    }
  });

  await removeStoredFiles(imageAssets);
  const filesDeleted = await client.fileAsset.deleteMany({
    where: { id: { in: imageAssets.map((file) => file.id) } }
  });

  const courtsDeleted = await client.court.deleteMany({
    where: { id: { in: courtIds } }
  });

  const remainingCourts = await client.court.findMany({
    select: { id: true, name: true, clubId: true }
  });

  return {
    courtsDeleted: courtsDeleted.count,
    bookingsDeleted: bookingsDeleted.count,
    filesDeleted: filesDeleted.count,
    courtNames: courts.map((court) => court.name),
    remainingCourts
  };
}

async function main() {
  const scopedClubId = parseClubIdArg(process.argv.slice(2));
  const result = await deleteAllCourts(prisma, { clubId: scopedClubId });

  if (result.courtsDeleted === 0) {
    console.log(scopedClubId ? `No courts found for club ${scopedClubId}.` : "No courts found.");
  } else {
    console.log(`Removed ${result.courtsDeleted} court(s).`);
    console.log(`Removed ${result.bookingsDeleted} booking(s) tied to those courts.`);
    console.log(`Removed ${result.filesDeleted} court image file record(s).`);
    if (result.courtNames?.length) {
      console.log(`Courts: ${result.courtNames.join(", ")}`);
    }
  }

  if (result.remainingCourts.length > 0) {
    console.error(`Still in database: ${result.remainingCourts.length} court(s).`);
    for (const court of result.remainingCourts) {
      console.error(`- ${court.name} (${court.id}) clubId=${court.clubId ?? "null"}`);
    }
    if (scopedClubId) {
      console.error("Run without --club-id to delete courts for every club, including null clubId rows.");
    }
    process.exitCode = 1;
    return;
  }

  console.log("All courts removed from the database.");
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
