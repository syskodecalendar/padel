import test from "node:test";
import assert from "node:assert/strict";
import {
  detectMimeFromBuffer,
  validateUploadPayload
} from "../src/utils/uploadValidation.js";
import { assertSafeUploadFilename } from "../src/utils/uploadPathSafety.js";
import { HttpError } from "../src/errors/httpError.js";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

test("detectMimeFromBuffer identifies PNG", () => {
  assert.equal(detectMimeFromBuffer(TINY_PNG), "image/png");
});

test("validateUploadPayload accepts matching PNG upload", () => {
  const result = validateUploadPayload({
    filename: "court.png",
    mimeType: "image/png",
    base64Data: TINY_PNG.toString("base64")
  });
  assert.equal(result.mimeType, "image/png");
  assert.equal(result.safeName, "court.png");
  assert.equal(result.buffer.length, TINY_PNG.length);
});

test("validateUploadPayload rejects mismatched content type", () => {
  assert.throws(
    () =>
      validateUploadPayload({
        filename: "court.jpg",
        mimeType: "image/jpeg",
        base64Data: TINY_PNG.toString("base64")
      }),
    (err) => err instanceof HttpError && err.code === "INVALID_FILE_TYPE"
  );
});

test("validateUploadPayload rejects path traversal filenames", () => {
  assert.throws(
    () =>
      validateUploadPayload({
        filename: "../../etc/passwd.png",
        mimeType: "image/png",
        base64Data: TINY_PNG.toString("base64")
      }),
    (err) => err instanceof HttpError && err.code === "INVALID_FILENAME"
  );
});

test("assertSafeUploadFilename rejects directory separators", () => {
  assert.throws(
    () => assertSafeUploadFilename("nested/evil.png"),
    (err) => err.code === "INVALID_FILENAME"
  );
});
