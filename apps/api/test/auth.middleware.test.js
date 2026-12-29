import test from "node:test";
import assert from "node:assert/strict";
import { requireRole } from "../src/middleware/auth.js";

function createRes() {
  return {
    statusCode: null,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    }
  };
}

test("requireRole blocks missing auth", () => {
  const req = { user: null };
  const res = createRes();
  const next = () => {
    throw new Error("next should not run");
  };
  requireRole(["CLUB_ADMIN"])(req, res, next);
  assert.equal(res.statusCode, 401);
});

test("requireRole allows valid role", () => {
  const req = { user: { role: "CLUB_ADMIN" } };
  const res = createRes();
  let called = false;
  requireRole(["CLUB_ADMIN"])(req, res, () => {
    called = true;
  });
  assert.equal(called, true);
});
