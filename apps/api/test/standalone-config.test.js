import test from "node:test";
import assert from "node:assert/strict";
import { applyStandaloneDefaults, verifyStandaloneConfiguration } from "../src/middleware/standaloneConfig.js";

function config() {
  return {
    APP_PROFILE: "render-staging", NODE_ENV: "production", LOCAL_ISOLATED: "false",
    DATABASE_URL: "postgresql://staging:password@private-db/padel_club_staging",
    JWT_ACCESS_SECRET: "a".repeat(48), JWT_REFRESH_SECRET: "b".repeat(48), JWT_REGISTRATION_SECRET: "c".repeat(48),
    FRONTEND_URL: "https://padel-demo.lovable.app,http://localhost:5173",
    RENDER_EXTERNAL_URL: "https://padel-staging.onrender.com", UPLOAD_ROOT_DIR: "/var/data/uploads"
  };
}
test("Render defaults public URLs without loading a local env file", () => {
  const env = config();
  applyStandaloneDefaults(env);
  assert.equal(env.API_PUBLIC_BASE_URL, env.RENDER_EXTERNAL_URL);
  assert.equal(env.API_PUBLIC_URL, env.RENDER_EXTERNAL_URL);
  assert.ok(env.FRONTEND_URL.split(",").includes(env.RENDER_EXTERNAL_URL));
  assert.ok(env.FRONTEND_URL.split(",").includes("https://padel-demo.lovable.app"));
  applyStandaloneDefaults(env);
  assert.equal(env.FRONTEND_URL.split(",").filter(origin => origin === env.RENDER_EXTERNAL_URL).length, 1);
  assert.doesNotThrow(() => verifyStandaloneConfiguration(env));
});
test("Render guard rejects accidental live DB name, weak secrets, wildcard origins and live payments", () => {
  for (const [key, value] of [
    ["DATABASE_URL", "postgresql://live:password@old-db/padeltourclub"],
    ["JWT_ACCESS_SECRET", "change-me-access-secret"], ["JWT_REFRESH_SECRET", "a".repeat(48)],
    ["FRONTEND_URL", "https://*.lovable.app"], ["FRONTEND_URL", "https://app.example/path"],
    ["FRONTEND_URL", ""], ["API_PUBLIC_URL", "http://api.example"],
    ["UPLOAD_ROOT_DIR", "./uploads"], ["EAZY_GATEWAY_ENABLED", "true"], ["LOCAL_ISOLATED", "true"]
  ]) {
    const env = config();
    applyStandaloneDefaults(env);
    env[key] = value;
    assert.throws(() => verifyStandaloneConfiguration(env), `expected rejection: ${key}`);
  }
});
test("explicit custom API origins are retained", () => {
  const env = config();
  env.API_PUBLIC_BASE_URL = "https://staging-api.example.com";
  applyStandaloneDefaults(env);
  assert.equal(env.API_PUBLIC_URL, "https://staging-api.example.com");
  assert.doesNotThrow(() => verifyStandaloneConfiguration(env));
});
