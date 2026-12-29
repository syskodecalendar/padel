import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import bcrypt from "bcryptjs";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { hashToken, signAccessToken, signRefreshToken, AUTH_PORTALS } from "../src/services/tokenService.js";

// Stub only persistence; exercise the real HTTP middleware and token lifecycle.
const user = { id: "mobile-member", email: "member@local.test", role: "MEMBER", fullName: "Local Member", clubId: "club-1", passwordHash: await bcrypt.hash("TestMember12345", 4) };
let sessions = new Map();
prisma.user.findFirst = async () => user;
prisma.user.findUnique = async () => user;
prisma.authSession.create = async ({ data }) => {
  const session = { ...data, id: `session-${sessions.size}`, status: "ACTIVE" };
  sessions.set(session.id, session);
  return session;
};
prisma.authSession.findUnique = async ({ where }) => {
  const session = sessions.get(where.id);
  return session ? { ...session, user } : null;
};
prisma.authSession.update = async ({ where, data }) => Object.assign(sessions.get(where.id), data);
prisma.authSession.updateMany = async ({ where, data }) => {
  let count = 0;
  for (const session of sessions.values()) {
    if (Object.entries(where).every(([key, value]) => session[key] === value)) {
      Object.assign(session, data); count++;
    }
  }
  return { count };
};
prisma.auditLog.create = async () => ({});
prisma.fileAsset.findFirst = async () => null;
prisma.booking.findMany = async ({ where }) => {
  assert.equal(where.userId, user.id);
  return [{ id: "booking-1", user: { ...user }, amount: 123n }];
};

const base = "/api/mobile/v1";
test("native login returns tokens without cookies; web login keeps cookie behavior", async () => {
  const mobile = await request(app).post(`${base}/auth/login`).send({ email: user.email, password: "TestMember12345" }).expect(200);
  assert.ok(mobile.body.accessToken);
  assert.ok(mobile.body.refreshToken);
  assert.equal(mobile.body.tokenType, "Bearer");
  assert.equal(mobile.headers["set-cookie"], undefined);
  assert.equal(mobile.headers["cache-control"], "no-store");
  const web = await request(app).post("/api/auth/login").set("Origin", "http://localhost:5174").send({ email: user.email, password: "TestMember12345" }).expect(200);
  assert.ok(web.headers["set-cookie"]);
  assert.equal(web.body.accessToken, undefined);
});
test("mobile ignores cookies, requires bearer, scopes bookings and strips password hashes", async () => {
  const login = await request(app).post(`${base}/auth/login`).send({ email: user.email, password: "TestMember12345" });
  const access = login.body.accessToken;
  await request(app).get(`${base}/auth/me`).set("Cookie", `${AUTH_PORTALS.member.access}=${access}`).expect(401);
  await request(app).get(`${base}/auth/me`).set("Authorization", "Bearer invalid").expect(401);
  const bookings = await request(app).get(`${base}/bookings`).set("Authorization", `Bearer ${access}`).expect(200);
  assert.equal(bookings.body[0].user.passwordHash, undefined);
  assert.equal(bookings.body[0].amount, "123");
});
test("refresh rotates tokens once and logout revokes mobile access immediately", async () => {
  const login = await request(app).post(`${base}/auth/login`).send({ email: user.email, password: "TestMember12345" });
  const original = login.body.refreshToken;
  const refresh = await request(app).post(`${base}/auth/refresh`).send({ refreshToken: original }).expect(200);
  assert.notEqual(refresh.body.refreshToken, original);
  await request(app).post(`${base}/auth/refresh`).send({ refreshToken: original }).expect(401);
  await request(app).post(`${base}/auth/logout`).send({ refreshToken: refresh.body.refreshToken }).expect(200);
  await request(app).get(`${base}/auth/me`).set("Authorization", `Bearer ${refresh.body.accessToken}`).expect(401);
});
test("revoked and expired sessions cannot authenticate; mobile hides admin routes", async () => {
  const expired = { id: "expired", userId: user.id, status: "ACTIVE", expiresAt: new Date(0) };
  sessions.set(expired.id, expired);
  await request(app).get(`${base}/auth/me`).set("Authorization", `Bearer ${signAccessToken(user, expired.id)}`).expect(401);
  await request(app).get(`${base}/auth/me`).set("Authorization", `Bearer ${signAccessToken(user)}`).expect(401);
  await request(app).post(`${base}/auth/register-guest`).send({}).expect(404);
  await request(app).post(`${base}/courts`).send({}).expect(404);
});
test("web mutations still require an allowed origin; browser mobile requests are checked", async () => {
  await request(app).post("/api/auth/login").send({ email: user.email, password: "TestMember12345" }).expect(403);
  await request(app).post(`${base}/auth/login`).set("Origin", "https://untrusted.example").send({ email: user.email, password: "TestMember12345" }).expect(403);
});
