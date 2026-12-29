import test from "node:test";
import assert from "node:assert/strict";
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken
} from "../src/services/tokenService.js";

test("hashToken creates deterministic hash", () => {
  const one = hashToken("abc");
  const two = hashToken("abc");
  assert.equal(one, two);
});

test("refresh token can be verified", () => {
  const user = { id: "u1", role: "CLUB_ADMIN", email: "a@b.com" };
  const refresh = signRefreshToken(user, "session-id");
  const payload = verifyRefreshToken(refresh);
  assert.equal(payload.sid, "session-id");
  assert.equal(payload.sub, "u1");
});

test("access token signs successfully", () => {
  const user = { id: "u1", role: "CLUB_ADMIN", email: "a@b.com" };
  const token = signAccessToken(user);
  assert.equal(typeof token, "string");
  assert.ok(token.length > 20);
});
