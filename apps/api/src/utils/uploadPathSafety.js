import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import { HttpError } from "../errors/httpError.js";

const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** @returns {string} */
export function getUploadRoot() {
  return path.resolve(apiRoot, process.env.UPLOAD_ROOT_DIR ?? "uploads");
}

/**
 * Resolves a storage key under uploadRoot and rejects path traversal.
 * @param {string} storageKey
 * @param {string} [uploadRoot]
 * @returns {string} Absolute path within upload root
 */
export function resolveUploadPath(storageKey, uploadRoot = getUploadRoot()) {
  if (typeof storageKey !== "string" || !storageKey.trim()) {
    throw HttpError.badRequest("Invalid storage key", "INVALID_STORAGE_PATH");
  }
  if (storageKey.includes("\0")) {
    throw HttpError.badRequest("Invalid storage key", "INVALID_STORAGE_PATH");
  }
  const normalizedKey = storageKey.replace(/\\/g, "/");
  if (normalizedKey.startsWith("/") || /^[a-zA-Z]:/.test(normalizedKey)) {
    throw HttpError.badRequest("Invalid storage key", "INVALID_STORAGE_PATH");
  }
  if (normalizedKey.split("/").some((segment) => segment === "..")) {
    throw HttpError.badRequest("Invalid storage key", "INVALID_STORAGE_PATH");
  }

  const resolvedRoot = path.resolve(uploadRoot);
  const resolvedPath = path.resolve(resolvedRoot, storageKey);
  const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : `${resolvedRoot}${path.sep}`;
  if (resolvedPath !== resolvedRoot && !resolvedPath.startsWith(rootPrefix)) {
    throw HttpError.badRequest("Invalid storage path", "INVALID_STORAGE_PATH");
  }
  return resolvedPath;
}

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".pdf",
  ".csv"
]);

/**
 * @param {string} filename
 * @returns {string} Safe extension including leading dot, or empty string
 */
export function sanitizeUploadExtension(filename) {
  const base = path.basename(String(filename ?? ""));
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) return "";
  return ext;
}

/**
 * @param {string} ownerType
 * @param {string} ownerId
 * @param {string} filename
 * @returns {string}
 */
/**
 * Rejects path traversal and unsafe characters in client-supplied filenames.
 * @param {string} filename
 * @returns {string}
 */
export function assertSafeUploadFilename(filename) {
  const name = String(filename ?? "").trim();
  if (!name) {
    throw HttpError.badRequest("Invalid filename", "INVALID_FILENAME");
  }
  if (name.includes("\0")) {
    throw HttpError.badRequest("Invalid filename", "INVALID_FILENAME");
  }
  if (/[/\\]/.test(name)) {
    throw HttpError.badRequest("Invalid filename", "INVALID_FILENAME");
  }
  if (name.split(/[/\\]/).some((segment) => segment === "..")) {
    throw HttpError.badRequest("Invalid filename", "INVALID_FILENAME");
  }
  if (name.includes("..")) {
    throw HttpError.badRequest("Invalid filename", "INVALID_FILENAME");
  }
  const base = path.basename(name);
  if (base !== name) {
    throw HttpError.badRequest("Invalid filename", "INVALID_FILENAME");
  }
  return base;
}

export function buildStorageKey(ownerType, ownerId, filename) {
  const safeName = assertSafeUploadFilename(filename);
  const ext = sanitizeUploadExtension(safeName);
  const storageKey = `${ownerType}/${ownerId}/${Date.now()}-${crypto.randomUUID()}${ext}`;
  resolveUploadPath(storageKey);
  return storageKey;
}
