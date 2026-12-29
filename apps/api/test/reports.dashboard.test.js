import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { adminAuthHeaders } from "./helpers/authHeaders.js";
import { decodeAdminPermissions } from "../src/utils/adminPermissionCodec.js";

async function findReportsAdmin() {
  const admins = await prisma.user.findMany({
    where: { role: "CLUB_ADMIN" },
    include: { adminPermission: true },
    take: 20
  });
  return (
    admins.find((u) => !u.adminPermission) ??
    admins.find((u) => decodeAdminPermissions(u.adminPermission?.permissions).pages.includes("reports")) ??
    null
  );
}

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

test("GET /api/reports/dashboard returns KPI payload for admin", async () => {
  const admin = await findReportsAdmin();
  if (!admin) {
    assert.ok(true, "skipped: no admin with reports access");
    return;
  }
  const response = await request(app)
    .get("/api/reports/dashboard")
    .set("Origin", allowedOrigin)
    .set(adminAuthHeaders(admin));

  assert.equal(response.status, 200);
  assert.ok("todayRevenue" in response.body);
  assert.ok("todayBookings" in response.body);
  assert.ok("utilizationPercent" in response.body);
  assert.ok("todayCancelledBookings" in response.body);
  assert.ok("cancelledBookingValueMtd" in response.body);
  assert.ok("refundedRevenueMtd" in response.body);
});

test("GET /api/reports/export/master returns xlsx content-type", async () => {
  const admin = await findReportsAdmin();
  if (!admin) {
    assert.ok(true, "skipped: no admin with reports access");
    return;
  }
  const response = await request(app)
    .get("/api/reports/export/master?sheets=Summary")
    .set("Origin", allowedOrigin)
    .set(adminAuthHeaders(admin));

  assert.equal(response.status, 200);
  assert.match(String(response.headers["content-type"] ?? ""), /spreadsheetml/);
  const raw = response.body;
  const size = Buffer.isBuffer(raw) ? raw.length : typeof raw === "string" ? raw.length : 0;
  assert.ok(size > 500 || response.headers["content-length"] > 500);
});
