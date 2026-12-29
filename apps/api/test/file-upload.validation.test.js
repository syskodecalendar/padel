import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/db.js";
import { adminAuthHeaders } from "./helpers/authHeaders.js";

const allowedOrigin = (process.env.FRONTEND_URL ?? "http://localhost:5173")
  .split(",")[0]
  .trim();

const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

async function adminAuth() {
  const user = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  if (!user) return null;
  return { user, headers: adminAuthHeaders(user) };
}

test("POST /api/files/upload rejects invalid ownerType", async () => {
  const auth = await adminAuth();
  if (!auth) {
    assert.ok(true, "skipped: no admin user");
    return;
  }

  const response = await request(app)
    .post("/api/files/upload")
    .set("Origin", allowedOrigin)
    .set(auth.headers)
    .send({
      filename: "test.jpg",
      mimeType: "image/jpeg",
      base64Data: TINY_PNG_BASE64,
      ownerType: "../../../evil",
      ownerId: auth.user.id
    })
    .expect(400);

  assert.equal(response.body.code, "VALIDATION_ERROR");
});

test("POST /api/files/upload rejects non-uuid ownerId", async () => {
  const auth = await adminAuth();
  if (!auth) {
    assert.ok(true, "skipped: no admin user");
    return;
  }

  const response = await request(app)
    .post("/api/files/upload")
    .set("Origin", allowedOrigin)
    .set(auth.headers)
    .send({
      filename: "test.jpg",
      mimeType: "image/jpeg",
      base64Data: TINY_PNG_BASE64,
      ownerType: "COURT_IMAGE",
      ownerId: "../../etc/passwd"
    })
    .expect(400);

  assert.equal(response.body.code, "VALIDATION_ERROR");
});

test("POST /api/files/upload accepts valid payload", async () => {
  const auth = await adminAuth();
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  if (!auth || !court) {
    assert.ok(true, "skipped: no admin or court");
    return;
  }

  const response = await request(app)
    .post("/api/files/upload")
    .set("Origin", allowedOrigin)
    .set(auth.headers)
    .send({
      filename: "court.png",
      mimeType: "image/png",
      base64Data: TINY_PNG_BASE64,
      ownerType: "COURT_IMAGE",
      ownerId: court.id
    })
    .expect(201);

  assert.equal(response.body.ownerType, "COURT_IMAGE");
  assert.equal(response.body.ownerId, court.id);
  assert.ok(response.body.storageKey?.startsWith(`COURT_IMAGE/${court.id}/`));
  assert.ok(!response.body.storageKey.includes(".."));

  await prisma.fileAsset.delete({ where: { id: response.body.id } }).catch(() => undefined);
});

test("POST /api/files/upload rejects traversal filename", async () => {
  const auth = await adminAuth();
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  if (!auth || !court) {
    assert.ok(true, "skipped: no admin or court");
    return;
  }

  const response = await request(app)
    .post("/api/files/upload")
    .set("Origin", allowedOrigin)
    .set(auth.headers)
    .send({
      filename: "../escape.png",
      mimeType: "image/png",
      base64Data: TINY_PNG_BASE64,
      ownerType: "COURT_IMAGE",
      ownerId: court.id
    })
    .expect(400);

  assert.equal(response.body.code, "VALIDATION_ERROR");
});

test("POST /api/files/upload rejects executable extension", async () => {
  const auth = await adminAuth();
  const court = await prisma.court.findFirst({ where: { isActive: true } });
  if (!auth || !court) {
    assert.ok(true, "skipped: no admin or court");
    return;
  }

  const response = await request(app)
    .post("/api/files/upload")
    .set("Origin", allowedOrigin)
    .set(auth.headers)
    .send({
      filename: "malware.exe",
      mimeType: "image/png",
      base64Data: TINY_PNG_BASE64,
      ownerType: "COURT_IMAGE",
      ownerId: court.id
    })
    .expect(400);

  assert.ok(
    response.body.code === "VALIDATION_ERROR" || response.body.code === "INVALID_FILE_TYPE"
  );
});
