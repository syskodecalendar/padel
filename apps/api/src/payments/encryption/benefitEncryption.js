import crypto from "crypto";

/** @see ./BENEFIT_GATEWAY_FROZEN.md — do not change encryption without bank re-test */

/** Fixed IV per BENEFIT Payment Gateway hosted integration docs. */
const BENEFIT_IV = Buffer.from("PGKEYENCDECIVSPC", "utf8");

function normalizeKey256(resourceKey) {
  const buf = Buffer.from(String(resourceKey ?? ""), "utf8");
  if (buf.length === 32) return buf;
  if (buf.length > 32) return buf.subarray(0, 32);
  return Buffer.concat([buf, Buffer.alloc(32 - buf.length, 0)]);
}

function toTransactionArray(transactionObject) {
  if (Array.isArray(transactionObject)) return transactionObject;
  return [transactionObject ?? {}];
}

function buildPlaintext(transactionObject) {
  const plainJson = JSON.stringify(toTransactionArray(transactionObject));
  return encodeURIComponent(plainJson);
}

function parseDecryptedPayload(decryptedUtf8) {
  let raw = decryptedUtf8.trim();
  try {
    raw = decodeURIComponent(raw);
  } catch {
    /* already decoded */
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed[0] ?? {};
    return parsed;
  }
  return Object.fromEntries(new URLSearchParams(trimmed));
}

/**
 * BENEFIT Payment Gateway trandata encryption:
 * 1. JSON array with one transaction object
 * 2. encodeURIComponent(JSON)
 * 3. AES-256-CBC, IV "PGKEYENCDECIVSPC", PKCS7, uppercase hex output
 */
export function encryptTrandata(transactionObject, resourceKey) {
  const plaintext = buildPlaintext(transactionObject);
  const cipher = crypto.createCipheriv("aes-256-cbc", normalizeKey256(resourceKey), BENEFIT_IV);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return encrypted.toString("hex").toUpperCase();
}

export function decryptTrandata(trandataHex, resourceKey) {
  const encrypted = Buffer.from(String(trandataHex ?? "").trim(), "hex");
  const decipher = crypto.createDecipheriv("aes-256-cbc", normalizeKey256(resourceKey), BENEFIT_IV);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  return parseDecryptedPayload(decrypted);
}
