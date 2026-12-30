import { mkdir } from "node:fs/promises";
import { applyStandaloneDefaults, verifyStandaloneConfiguration } from "../apps/api/src/middleware/standaloneConfig.js";

if (process.env.APP_PROFILE !== "render-staging") throw new Error("Set APP_PROFILE=render-staging.");
applyStandaloneDefaults();
verifyStandaloneConfiguration();
await mkdir(process.env.UPLOAD_ROOT_DIR, { recursive: true });
const { bootstrapStandalone } = await import("../apps/api/prisma/bootstrap-standalone.js");
await bootstrapStandalone();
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
