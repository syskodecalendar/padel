import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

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
process.exitCode = result.status ?? 1;
