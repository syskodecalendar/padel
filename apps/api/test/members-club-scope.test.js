import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { registerMember } from "../src/services/authService.js";
import { resolvePublicClubId } from "../src/services/aboutFacilityService.js";
import { adminAuthHeaders } from "./helpers/authHeaders.js";

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

test("registerMember assigns resolvePublicClubId even when DEFAULT_CLUB_ID is empty", async () => {
  const previous = process.env.DEFAULT_CLUB_ID;
  process.env.DEFAULT_CLUB_ID = "";

  const expectedClubId = await resolvePublicClubId();
  if (!expectedClubId) {
    process.env.DEFAULT_CLUB_ID = previous;
    assert.ok(true, "skipped: no club in DB");
    return;
  }

  const email = `club-reg-${Date.now()}@example.test`;
  let user;
  try {
    user = await registerMember({
      email,
      password: "TestPass123!",
      fullName: "Club Scope Reg"
    });
    assert.equal(user.clubId, expectedClubId);
    assert.equal(user.role, "MEMBER");
  } finally {
    process.env.DEFAULT_CLUB_ID = previous;
    if (user?.id) {
      await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    } else {
      await prisma.user.deleteMany({ where: { email } }).catch(() => undefined);
    }
  }
});

test("GET /api/members is club-scoped and includes same-club MEMBER", async () => {
  const admin = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  if (!admin?.clubId) {
    assert.ok(true, "skipped: no admin with clubId");
    return;
  }

  const email = `club-list-${Date.now()}@example.test`;
  const member = await prisma.user.create({
    data: {
      email,
      fullName: "Listed Member",
      role: "MEMBER",
      clubId: admin.clubId,
      memberProfile: { create: { status: "ACTIVE" } }
    }
  });

  const orphanEmail = `club-orphan-${Date.now()}@example.test`;
  const orphan = await prisma.user.create({
    data: {
      email: orphanEmail,
      fullName: "Orphan Member",
      role: "MEMBER",
      clubId: null,
      memberProfile: { create: { status: "ACTIVE" } }
    }
  });

  try {
    const response = await request(app)
      .get("/api/members")
      .set("Origin", allowedOrigin)
      .set(adminAuthHeaders(admin));

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.body));
    const ids = response.body.map((row) => row.id);
    assert.ok(ids.includes(member.id), "same-club member should be listed");
    assert.equal(ids.includes(orphan.id), false, "null-club member should be excluded");
  } finally {
    await prisma.user.delete({ where: { id: member.id } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: orphan.id } }).catch(() => undefined);
  }
});
