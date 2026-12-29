import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
const root = fileURLToPath(new URL("../", import.meta.url));
dotenv.config({ path: path.join(root, "apps/api/.env"), override: true });
const result = spawnSync(process.execPath, ["--test",
  "test/mobile-api.test.js", "test/local-isolation.test.js",
  "test/auth.middleware.test.js", "test/auth-portal.test.js", "test/token.service.test.js", "test/health.test.js"
], { cwd: path.join(root, "apps/api"), stdio: "inherit" });
process.exit(result.status ?? 1);
