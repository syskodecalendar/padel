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

test("POST /api/courts rejects invalid body with VALIDATION_ERROR", async () => {
  const auth = await adminAuth();
  if (!auth) {
    assert.ok(true, "skipped: no admin user");
    return;
  }

  const response = await request(app)
    .post("/api/courts")
    .set("Origin", allowedOrigin)
    .set(auth)
    .send({ name: "" })
    .expect(400);

  assert.equal(response.body.code, "VALIDATION_ERROR");
  assert.ok(response.body.details);
});

test("PUT /api/guests/:id returns 404 NOT_FOUND for missing guest", async () => {
  const auth = await adminAuth();
  if (!auth) {
    assert.ok(true, "skipped: no admin user");
    return;
  }

  const response = await request(app)
    .put("/api/guests/00000000-0000-4000-8000-000000000099")
    .set("Origin", allowedOrigin)
    .set(auth)
    .send({ fullName: "Nobody" })
    .expect(404);

  assert.equal(response.body.code, "NOT_FOUND");
});

test("POST /api/coaches/:coachId/availability returns 409 on overlap", async () => {
  const auth = await adminAuth();
  const coach = await prisma.coach.findFirst();
  if (!auth || !coach) {
    assert.ok(true, "skipped: no admin or coach");
    return;
  }

  const existing = await prisma.coachAvailability.findFirst({
    where: { coachId: coach.id }
  });
  if (!existing) {
    assert.ok(true, "skipped: no coach availability row");
    return;
  }

  const response = await request(app)
    .post(`/api/coaches/${coach.id}/availability`)
    .set("Origin", allowedOrigin)
    .set(auth)
    .send({
      dayOfWeek: existing.dayOfWeek,
      startTime: existing.startTime,
      endTime: existing.endTime
    })
    .expect(409);

  assert.equal(response.body.code, "AVAILABILITY_OVERLAP");
});
