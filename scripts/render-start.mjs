import { mkdir } from "node:fs/promises";
import { applyStandaloneDefaults, verifyStandaloneConfiguration } from "../apps/api/src/middleware/standaloneConfig.js";

if (process.env.APP_PROFILE !== "render-staging") throw new Error("Set APP_PROFILE=render-staging.");
applyStandaloneDefaults();
verifyStandaloneConfiguration();
await mkdir(process.env.UPLOAD_ROOT_DIR, { recursive: true });
const { bootstrapStandalone } = await import("../apps/api/prisma/bootstrap-standalone.js");
const club = await bootstrapStandalone();
if (process.env.SEED_DEMO_SYSTEM === "true") {
  try {
    const { populateDemoSystem } = await import("../apps/api/prisma/seed-demo-system.js");
    console.log((await populateDemoSystem(club.id)).message);
  } catch (error) {
    console.error("Demo system population could not be completed; retry from the dashboard:", error);
  }
}
if (process.env.SEED_DEMO_TOURNAMENTS === "true") {
  try {
    const { seedDemoTournaments } = await import("../apps/api/prisma/seed-demo-tournaments.js");
    console.log(await seedDemoTournaments(club.id) ? "Demo tournaments and teams added." : "Demo tournaments were already added; nothing changed.");
    const { seedDemoShowcase } = await import("../apps/api/prisma/seed-demo-showcase.js");
    console.log((await seedDemoShowcase(club.id)).message);
  } catch (error) {
    // Demo content must never stop the service from starting; the next start resumes it.
    console.error("Demo tournaments could not be completed:", error);
  }
}
const { default: app } = await import("../apps/api/src/app.js");
const { prisma } = await import("../apps/api/src/db.js");
const { startGrowthWorker } = await import("../apps/api/src/services/growth/worker.js");
const stopGrowthWorker = startGrowthWorker();
const server = app.listen(Number(process.env.PORT || 10000), "0.0.0.0", () => {
  console.log("Padel dashboard ready at /admin/; mobile API ready at /api/mobile/v1.");
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    stopGrowthWorker();
    server.close(async () => { await prisma.$disconnect(); process.exit(0); });
    setTimeout(() => process.exit(1), 25000).unref();
  });
}
