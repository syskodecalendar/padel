import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { adminAuthHeaders } from "./helpers/authHeaders.js";

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

async function findClubAdmin() {
  return prisma.user.findFirst({
    where: { role: "CLUB_ADMIN" },
    orderBy: { createdAt: "asc" }
  });
}

test("GET /api/admin/bootstrap returns batched domain payload for admin", async () => {
  const admin = await findClubAdmin();
  if (!admin) {
    assert.ok(true, "skipped: no club admin");
    return;
  }

  const response = await request(app)
    .get("/api/admin/bootstrap")
    .set("Origin", allowedOrigin)
    .set(adminAuthHeaders(admin));

  assert.equal(response.status, 200);
  assert.ok(Array.isArray(response.body.courts));
  assert.ok(Array.isArray(response.body.bookings));
  assert.ok(Array.isArray(response.body.payments));
  assert.ok(Array.isArray(response.body.members));
  assert.ok(Array.isArray(response.body.coaches));
  assert.ok(Array.isArray(response.body.equipment));
  if (response.body.equipment.length > 0) {
    const first = response.body.equipment[0];
    assert.equal(typeof first.quantityInUseNow, "number");
    assert.equal(first.quantityInUseNow, first.quantityReserved);
    assert.equal(typeof first.available, "number");
  }
  assert.ok(Array.isArray(response.body.notifications));
  assert.ok(Array.isArray(response.body.offers));
  assert.ok(Array.isArray(response.body.partnerEnquiries));
});

test("GET /api/admin/bootstrap?include=slots embeds court slot data", async () => {
  const admin = await findClubAdmin();
  if (!admin) {
    assert.ok(true, "skipped: no club admin");
    return;
  }

  const response = await request(app)
    .get("/api/admin/bootstrap?include=slots")
    .set("Origin", allowedOrigin)
    .set(adminAuthHeaders(admin));

  assert.equal(response.status, 200);
  const courts = response.body.courts;
  assert.ok(Array.isArray(courts));
  if (courts.length > 0) {
    const first = courts[0];
    assert.ok("rateBands" in first || "slots" in first || "slotTemplates" in first);
  }
});
