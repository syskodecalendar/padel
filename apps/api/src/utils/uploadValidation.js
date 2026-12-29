import { HttpError } from "../errors/httpError.js";
import { MAX_UPLOAD_BYTES, maxUploadMegabytes } from "./uploadLimits.js";
import { assertSafeUploadFilename, sanitizeUploadExtension } from "./uploadPathSafety.js";

const MIME_ALIASES = {
  "image/x-png": "image/png",
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg"
};

const EXT_TO_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".csv": "text/csv"
};

const ALLOWED_MIMES = new Set(Object.values(EXT_TO_MIME));

function normalizeMime(mimeType) {
  const normalized = String(mimeType ?? "").toLowerCase().trim();
  return MIME_ALIASES[normalized] ?? normalized;
}

function isMostlyText(buffer) {
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  if (sample.length === 0) return false;
  for (const byte of sample) {
    if (byte === 9 || byte === 10 || byte === 13) continue;
    if (byte >= 32 && byte <= 126) continue;
    if (byte >= 128) continue;
    return false;
  }
  return true;
}

/**
 * @param {Buffer} buffer
 * @returns {string | null}
 */
export function detectMimeFromBuffer(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString("ascii") === "%PDF") {
    return "application/pdf";
  }
  if (!buffer.includes(0) && isMostlyText(buffer)) {
    return "text/csv";
  }
  return null;
}

/**
 * @param {string} base64Data
 * @returns {Buffer}
 */
export function decodeUploadBuffer(base64Data) {
  if (typeof base64Data !== "string" || !base64Data.trim()) {
    throw HttpError.badRequest("Invalid file data", "INVALID_FILE_DATA");
  }
  const buffer = Buffer.from(base64Data, "base64");
  if (buffer.length === 0) {
    throw HttpError.badRequest("Empty file", "INVALID_FILE_DATA");
  }
  return buffer;
}

/**
 * Validates filename, declared mime, extension alignment, size, and magic bytes.
 * @param {{ filename: string, mimeType: string, base64Data: string }} payload
 * @returns {{ buffer: Buffer, safeName: string, mimeType: string }}
 */
export function validateUploadPayload({ filename, mimeType, base64Data }) {
  const safeName = assertSafeUploadFilename(filename);
  const normalizedMime = normalizeMime(mimeType);
  if (!ALLOWED_MIMES.has(normalizedMime)) {
    throw HttpError.badRequest("File type not allowed", "INVALID_FILE_TYPE");
  }

  const ext = sanitizeUploadExtension(safeName);
  if (!ext) {
    throw HttpError.badRequest("File extension not allowed", "INVALID_FILE_TYPE");
  }

  const expectedFromExt = EXT_TO_MIME[ext];
  if (expectedFromExt !== normalizedMime) {
    throw HttpError.badRequest("File type does not match extension", "INVALID_FILE_TYPE");
  }

  const buffer = decodeUploadBuffer(base64Data);
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw HttpError.badRequest(
      `File exceeds ${maxUploadMegabytes()}MB limit`,
      "FILE_TOO_LARGE"
    );
  }

  const detected = detectMimeFromBuffer(buffer);
  if (!detected || detected !== expectedFromExt) {
    throw HttpError.badRequest("File content does not match declared type", "INVALID_FILE_TYPE");
  }

  return { buffer, safeName, mimeType: normalizedMime };
}
