import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const apiEnv = path.join(root, "apps/api/.env");
if (existsSync(apiEnv)) {
  const current = readFileSync(apiEnv, "utf8");
  if (!/^LOCAL_ISOLATED=true$/m.test(current)) {
    throw new Error("An existing API .env is not marked LOCAL_ISOLATED. Move it outside this project before configuring the local copy.");
  }
  console.log("Existing isolated configuration retained.");
} else {
  const dbPassword = randomBytes(24).toString("hex");
  writeFileSync(path.join(root, ".env.local-docker"), `PADEL_LOCAL_DB_PASSWORD=${dbPassword}\n`, { mode: 0o600 });
  writeFileSync(apiEnv, `LOCAL_ISOLATED=true
NODE_ENV=development
DATABASE_URL=postgresql://padel_local:${dbPassword}@127.0.0.1:54329/padel_club_local_dev?schema=public
PORT=4000
FRONTEND_URL=http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:5174
JWT_ACCESS_SECRET=${randomBytes(48).toString("hex")}
JWT_REFRESH_SECRET=${randomBytes(48).toString("hex")}
JWT_REGISTRATION_SECRET=${randomBytes(48).toString("hex")}
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL_DAYS=14
COOKIE_SECURE=false
API_PUBLIC_BASE_URL=http://localhost:4000
API_PUBLIC_URL=http://localhost:4000
UPLOAD_ROOT_DIR=./uploads-local
DEFAULT_CLUB_ID=
MAILGUN_API_KEY=
MAILGUN_DOMAIN=
RECAPTCHA_SECRET_KEY=
BENEFIT_GATEWAY_ENABLED=false
BENEFIT_PAY_ENABLED=false
BENEFIT_ENABLED=false
EAZY_GATEWAY_ENABLED=false
EAZY_APPLE_PAY_ENABLED=false
`, { mode: 0o600 });
  console.log("Created independent local database credentials and token secrets.");
}
for (const app of ["Admin Panel", "padel-pro-management-os"]) {
  const file = path.join(root, "apps", app, ".env.development.local");
  if (!existsSync(file)) writeFileSync(file, "VITE_API_URL=http://localhost:4000/api\nVITE_USE_MOCK_DATA=false\nVITE_RECAPTCHA_SITE_KEY=\n");
}
mkdirSync(path.join(root, "apps/api/uploads-local"), { recursive: true });
console.log("Next: npm run local:db:up, npm run local:db:init, npm run local:start");
