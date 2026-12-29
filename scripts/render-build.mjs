import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const root = fileURLToPath(new URL("../", import.meta.url));
const api = path.join(root, "apps/api");
mkdirSync(path.join(api, "prisma/standalone"), { recursive: true });
writeFileSync(path.join(api, "prisma/standalone/schema.prisma"),
  readFileSync(path.join(api, "prisma/schema.prisma"), "utf8")
    .replace('"../src/generated/prisma"', '"../../src/generated/prisma"'));
const result = spawnSync(process.execPath,
  [path.join(root, "node_modules/prisma/build/index.js"), "generate", "--schema", "prisma/standalone/schema.prisma"],
  { cwd: api, stdio: "inherit" });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

// Bundle the existing admin UI for the same HTTPS origin as the API.
const admin = path.join(root, "apps/Admin Panel");
const requireFromAdmin = createRequire(path.join(admin, "package.json"));
const vite = path.join(path.dirname(requireFromAdmin.resolve("vite/package.json")), "bin/vite.js");
const adminBuild = spawnSync(process.execPath, [vite, "build", "--base=/admin/"], {
  cwd: admin,
  env: { ...process.env, VITE_API_URL: "/api", VITE_USE_MOCK_DATA: "false" },
  stdio: "inherit"
});
if (adminBuild.error) throw adminBuild.error;
process.exitCode = adminBuild.status ?? 1;
