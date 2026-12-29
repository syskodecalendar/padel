import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import dotenv from "dotenv";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { verifyLocalIsolation } from "../apps/api/src/middleware/localIsolation.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const api = path.join(root, "apps/api");
dotenv.config({ path: path.join(api, ".env"), override: true });
if (process.env.LOCAL_ISOLATED !== "true") throw new Error("Run npm run local:configure first.");
verifyLocalIsolation();
function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const mode = process.argv[2];
if (mode === "up" || mode === "stop") {
  run("docker", ["compose", "--env-file", ".env.local-docker", "-f", "compose.local.yml",
    ...(mode === "up" ? ["up", "-d", "--wait"] : ["stop"])]);
} else if (mode === "init") {
  const prisma = path.join(root, "node_modules/prisma/build/index.js");
  // The supplied legacy history is incomplete. The isolated DB uses a full
  // current-schema baseline and its own migration directory.
  mkdirSync(path.join(api, "prisma/local"), { recursive: true });
  const schema = readFileSync(path.join(api, "prisma/schema.prisma"), "utf8")
    .replace('"../src/generated/prisma"', '"../../src/generated/prisma"');
  writeFileSync(path.join(api, "prisma/local/schema.prisma"), schema);
  run(process.execPath, [prisma, "generate", "--schema", "prisma/local/schema.prisma"], api);
  run(process.execPath, [prisma, "migrate", "deploy", "--schema", "prisma/local/schema.prisma"], api);
  run(process.execPath, ["prisma/seed-local.js"], api);
} else throw new Error("Expected up, stop, or init.");
