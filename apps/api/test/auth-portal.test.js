import test from "node:test";
import assert from "node:assert/strict";
import { getRequestAuthPortal } from "../src/utils/authPortal.js";
import { getAccessCookieName, resolveAuthPortal, AUTH_PORTALS } from "../src/services/tokenService.js";

test("getRequestAuthPortal defaults to member", () => {
  assert.equal(getRequestAuthPortal({ headers: {} }), "member");
});

test("getRequestAuthPortal honors admin header", () => {
  assert.equal(getRequestAuthPortal({ headers: { "x-auth-portal": "admin" } }), "admin");
});

test("resolveAuthPortal and cookie names", () => {
  assert.equal(resolveAuthPortal("admin"), "admin");
  assert.equal(resolveAuthPortal("member"), "member");
  assert.equal(resolveAuthPortal(undefined), "member");
  assert.equal(getAccessCookieName("admin"), AUTH_PORTALS.admin.access);
  assert.equal(getAccessCookieName("member"), AUTH_PORTALS.member.access);
});
