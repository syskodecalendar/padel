import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import {
  buildImageUrl,
  resolvePublicClubId,
  serializeAboutFacilityItem
} from "../src/services/aboutFacilityService.js";

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

test("serializeAboutFacilityItem can include imageUrl", () => {
  const row = serializeAboutFacilityItem(
    {
      id: "f1",
      clubId: "c1",
      title: "Lockers",
      description: "Secure storage for players and guests at the club.",
      imageFileId: "file-1",
      sortOrder: 0,
      isPublished: true,
      createdAt: new Date(),
      updatedAt: new Date()
    },
    { includeImageUrl: true }
  );
  assert.equal(row.title, "Lockers");
  assert.ok(row.imageUrl === buildImageUrl("file-1") || row.imageUrl?.includes("file-1"));
});

test("GET /api/about-facilities is public and returns published items only", async () => {
  const clubId = await resolvePublicClubId();
  if (!clubId) {
    assert.ok(true, "skipped: no club in database");
    return;
  }

  const published = await prisma.aboutFacilityItem.create({
    data: {
      clubId,
      title: "Test Published Facility",
      description: "A published facility card for the about page integration test.",
      sortOrder: 999,
      isPublished: true
    }
  });
  const draft = await prisma.aboutFacilityItem.create({
    data: {
      clubId,
      title: "Test Draft Facility",
      description: "A draft facility card that must not appear on the public about endpoint.",
      sortOrder: 1000,
      isPublished: false
    }
  });

  try {
    const response = await request(app)
      .get("/api/about-facilities")
      .set("Origin", allowedOrigin)
      .expect(200);

    assert.ok(Array.isArray(response.body));
    const ids = response.body.map((row) => row.id);
    assert.ok(ids.includes(published.id));
    assert.ok(!ids.includes(draft.id));
  } finally {
    await prisma.aboutFacilityItem.deleteMany({
      where: { id: { in: [published.id, draft.id] } }
    });
  }
});

test("POST /api/about-facilities requires admin auth", async () => {
  const response = await request(app)
    .post("/api/about-facilities")
    .set("Origin", allowedOrigin)
    .send({
      title: "Unauthorized",
      description: "This create attempt should be rejected without admin authentication."
    })
    .expect(401);

  assert.equal(response.body.error, "Authentication required");
});

test("GET /api/about-facilities/admin requires admin auth", async () => {
  const response = await request(app).get("/api/about-facilities/admin").expect(401);
  assert.equal(response.body.error, "Authentication required");
});

test("ABOUT_FACILITY_IMAGE file content is public only when published and linked", async () => {
  const clubId = await resolvePublicClubId();
  if (!clubId) {
    assert.ok(true, "skipped: no club in database");
    return;
  }

  const item = await prisma.aboutFacilityItem.create({
    data: {
      clubId,
      title: "Image Access Test",
      description: "Facility used to verify public image access rules for about page photos.",
      isPublished: false,
      sortOrder: 998
    }
  });

  const file = await prisma.fileAsset.create({
    data: {
      clubId,
      ownerType: "ABOUT_FACILITY_IMAGE",
      ownerId: item.id,
      mimeType: "image/png",
      sizeBytes: 4,
      storageKey: `ABOUT_FACILITY_IMAGE/${item.id}/test.png`,
      originalName: "test.png"
    }
  });

  try {
    const blocked = await request(app).get(`/api/files/${file.id}/content`).expect(403);
    assert.equal(blocked.body.error, "Forbidden");

    await prisma.aboutFacilityItem.update({
      where: { id: item.id },
      data: { isPublished: true, imageFileId: file.id }
    });

    const allowed = await request(app).get(`/api/files/${file.id}/content`).expect(404);
    assert.equal(allowed.body.error, "File content not found");
  } finally {
    await prisma.fileAsset.deleteMany({ where: { id: file.id } });
    await prisma.aboutFacilityItem.delete({ where: { id: item.id } });
  }
});
