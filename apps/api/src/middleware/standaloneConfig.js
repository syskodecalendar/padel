import path from "node:path";

export function applyStandaloneDefaults(env = process.env) {
  if (env.APP_PROFILE !== "render-staging") return;
  if (!env.API_PUBLIC_BASE_URL) env.API_PUBLIC_BASE_URL = env.RENDER_EXTERNAL_URL;
  if (!env.API_PUBLIC_URL) env.API_PUBLIC_URL = env.API_PUBLIC_BASE_URL;
  if (env.API_PUBLIC_BASE_URL && env.FRONTEND_URL?.trim()) {
    const origins = env.FRONTEND_URL.split(",").map(s => s.trim()).filter(Boolean);
    if (!origins.includes(env.API_PUBLIC_BASE_URL)) origins.push(env.API_PUBLIC_BASE_URL);
    env.FRONTEND_URL = origins.join(",");
  }
}

export function verifyStandaloneConfiguration(env = process.env) {
  if (env.APP_PROFILE !== "render-staging") return;
  if (env.LOCAL_ISOLATED === "true") throw new Error("Do not enable LOCAL_ISOLATED on Render.");
  if (env.NODE_ENV !== "production") throw new Error("Render profile requires NODE_ENV=production.");
  let db;
  try { db = new URL(env.DATABASE_URL); } catch { throw new Error("A new staging DATABASE_URL is required."); }
  if (!["postgres:", "postgresql:"].includes(db.protocol) || !db.hostname ||
      db.pathname !== "/padel_club_staging") {
    throw new Error("Render profile requires its own database named padel_club_staging.");
  }
  const secrets = ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "JWT_REGISTRATION_SECRET"];
  for (const key of secrets) {
    if (!env[key] || env[key].length < 32 || /YOUR_|change-me|REPLACE_/i.test(env[key])) {
      throw new Error(`${key} must be a new secret of at least 32 characters.`);
    }
  }
  if (new Set(secrets.map(key => env[key])).size !== secrets.length) {
    throw new Error("Use different access, refresh and registration secrets.");
  }
  const origins = (env.FRONTEND_URL ?? "").split(",").map(s => s.trim()).filter(Boolean);
  if (!origins.length) throw new Error("Set FRONTEND_URL to your exact Lovable origins.");
  for (const origin of origins) {
    let url;
    try { url = new URL(origin); } catch { throw new Error("FRONTEND_URL contains an invalid origin."); }
    if (url.origin !== origin || origin.includes("*") ||
        (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname))) {
      throw new Error("FRONTEND_URL must list exact HTTPS origins (localhost is allowed for development).");
    }
  }
  for (const key of ["API_PUBLIC_BASE_URL", "API_PUBLIC_URL"]) {
    let url;
    try { url = new URL(env[key]); } catch { throw new Error(`${key} must be your public API URL.`); }
    if (url.protocol !== "https:" || url.origin !== env[key]) throw new Error(`${key} must be an HTTPS origin without a trailing slash.`);
  }
  if (!env.UPLOAD_ROOT_DIR || !path.isAbsolute(env.UPLOAD_ROOT_DIR)) {
    throw new Error("Set UPLOAD_ROOT_DIR to an absolute path on your persistent disk.");
  }
  for (const key of ["BENEFIT_GATEWAY_ENABLED", "BENEFIT_PAY_ENABLED", "BENEFIT_ENABLED", "EAZY_GATEWAY_ENABLED", "EAZY_APPLE_PAY_ENABLED"]) {
    if (env[key] === "true") throw new Error(`${key} must remain disabled in the staging profile.`);
  }
}
