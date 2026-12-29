import test from "node:test";
import assert from "node:assert/strict";
import {
  assertLoginAllowed,
  clearLoginFailure,
  markLoginFailure
} from "../src/services/loginAttemptService.js";

test("login attempt service blocks after repeated failures", () => {
  const email = "lock@test.com";
  const ip = "127.0.0.1";
  clearLoginFailure(email, ip);
  for (let i = 0; i < 8; i += 1) {
    markLoginFailure(email, ip);
  }
  assert.throws(() => assertLoginAllowed(email, ip));
  clearLoginFailure(email, ip);
});
