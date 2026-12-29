import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import {
  buildStorageKey,
  resolveUploadPath,
  sanitizeUploadExtension
} from "../src/utils/uploadPathSafety.js";

const uploadRoot = path.resolve("/var/padel/uploads");

test("sanitizeUploadExtension strips path components and unsafe extensions", () => {
  assert.equal(sanitizeUploadExtension("photo.jpg"), ".jpg");
  assert.equal(sanitizeUploadExtension("../../etc/passwd"), "");
  assert.equal(sanitizeUploadExtension("evil.exe"), "");
  assert.equal(sanitizeUploadExtension("nested/../../file.png"), ".png");
});

test("buildStorageKey produces keys under owner folders", () => {
  const ownerId = "0cbab9c4-5f75-4b64-8fd2-9dd72fd49e87";
  const key = buildStorageKey("COURT_IMAGE", ownerId, "court.jpg");
  assert.match(key, new RegExp(`^COURT_IMAGE/${ownerId}/\\d+-[0-9a-f-]+\\.jpg$`));
  assert.doesNotThrow(() => resolveUploadPath(key, uploadRoot));
});

test("resolveUploadPath rejects traversal via dot segments", () => {
  assert.throws(
    () => resolveUploadPath("../../outside.txt", uploadRoot),
    (err) => err.code === "INVALID_STORAGE_PATH"
  );
  assert.throws(
    () => resolveUploadPath("COURT_IMAGE/../outside.txt", uploadRoot),
    (err) => err.code === "INVALID_STORAGE_PATH"
  );
});

test("resolveUploadPath rejects absolute paths", () => {
  assert.throws(
    () => resolveUploadPath("/etc/passwd", uploadRoot),
    (err) => err.code === "INVALID_STORAGE_PATH"
  );
});

test("resolveUploadPath allows normal nested keys", () => {
  const key = "COURT_IMAGE/0cbab9c4-5f75-4b64-8fd2-9dd72fd49e87/123-abc.jpg";
  const resolved = resolveUploadPath(key, uploadRoot);
  assert.equal(resolved, path.resolve(uploadRoot, key));
});
