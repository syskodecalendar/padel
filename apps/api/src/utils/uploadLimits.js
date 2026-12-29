const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/** Max decoded file size in bytes (default 10 MB). Override with MAX_UPLOAD_BYTES env. */
export const MAX_UPLOAD_BYTES = parsePositiveInt(process.env.MAX_UPLOAD_BYTES, DEFAULT_MAX_BYTES);

/** Express JSON body limit — base64 adds ~33% plus JSON field overhead. */
export const MAX_UPLOAD_JSON_BODY = `${Math.ceil((MAX_UPLOAD_BYTES * 1.4) / (1024 * 1024))}mb`;

export function maxUploadMegabytes() {
  return Math.floor(MAX_UPLOAD_BYTES / (1024 * 1024));
}
