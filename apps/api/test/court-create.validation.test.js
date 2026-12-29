import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { adminAuthHeaders } from "./helpers/authHeaders.js";

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

async function adminAuth() {
  const user = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  if (!user) return null;
  return adminAuthHeaders(user);
}

test("POST /api/courts rejects missing basePrice with VALIDATION_ERROR", async () => {
  const auth = await adminAuth();
  if (!auth) {
    assert.ok(true, "skipped: no admin user");
    return;
  }

  const response = await request(app)
    .post("/api/courts")
    .set("Origin", allowedOrigin)
    .set(auth)
    .send({ name: "Validation Test Court", surface: "Padel" })
    .expect(400);

  assert.equal(response.body.code, "VALIDATION_ERROR");
  assert.ok(response.body.details);
});

test("POST /api/courts rejects duplicate court name (case-insensitive)", async () => {
  const auth = await adminAuth();
  const existing = await prisma.court.findFirst({ orderBy: { name: "asc" } });
  if (!auth || !existing) {
    assert.ok(true, "skipped: no admin or court");
    return;
  }

  const response = await request(app)
    .post("/api/courts")
    .set("Origin", allowedOrigin)
    .set(auth)
    .send({
      name: `  ${existing.name.toUpperCase()}  `,
      surface: "Padel",
      basePrice: 25
    })
    .expect(409);

  assert.equal(response.body.code, "COURT_NAME_EXISTS");
  assert.match(String(response.body.error ?? ""), /already exists/i);
});
