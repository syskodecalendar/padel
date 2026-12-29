import { fileURLToPath } from "node:url";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { applyStandaloneDefaults, verifyStandaloneConfiguration } from "../apps/api/src/middleware/standaloneConfig.js";

if (process.env.APP_PROFILE !== "render-staging") throw new Error("Set APP_PROFILE=render-staging.");
applyStandaloneDefaults();
verifyStandaloneConfiguration();
const root = fileURLToPath(new URL("../", import.meta.url));
const result = spawnSync(process.execPath,
  [path.join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy", "--schema", "prisma/standalone/schema.prisma"],
  { cwd: path.join(root, "apps/api"), stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
