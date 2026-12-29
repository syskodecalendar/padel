import test from "node:test";
import assert from "node:assert/strict";
import { verifyLocalIsolation } from "../src/middleware/localIsolation.js";

test("local isolation rejects a remote host, live credentials, and shared uploads", () => {
  const original = { ...process.env };
  try {
    Object.assign(process.env, {
      LOCAL_ISOLATED: "true", NODE_ENV: "development",
      DATABASE_URL: "postgresql://padel_local:local@127.0.0.1:54329/padel_club_local_dev",
      UPLOAD_ROOT_DIR: "./uploads-local", MAILGUN_API_KEY: "", RECAPTCHA_SECRET_KEY: "", SMTP_PASS: "",
      BENEFIT_GATEWAY_ENABLED: "false", BENEFIT_PAY_ENABLED: "false", BENEFIT_ENABLED: "false",
      EAZY_GATEWAY_ENABLED: "false", EAZY_APPLE_PAY_ENABLED: "false"
    });
    assert.doesNotThrow(verifyLocalIsolation);
    for (const [key, value] of [
      ["DATABASE_URL", "postgresql://padel_local:local@remote.example:54329/padel_club_local_dev"],
      ["MAILGUN_API_KEY", "test-nonempty"], ["EAZY_GATEWAY_ENABLED", "true"], ["UPLOAD_ROOT_DIR", "./uploads"]
    ]) {
      const before = process.env[key];
      process.env[key] = value;
      assert.throws(verifyLocalIsolation);
      process.env[key] = before;
    }
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in original)) delete process.env[key];
    Object.assign(process.env, original);
  }
});
