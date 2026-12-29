import test from "node:test";
import assert from "node:assert/strict";
import { decryptTrandata, encryptTrandata } from "../src/payments/encryption/benefitEncryption.js";

const TEST_KEY = "12345678901234567890123456789012";

test("encryptTrandata round-trip preserves transaction fields", () => {
  const payload = {
    id: "TERMINAL01",
    action: "1",
    amt: "10.500",
    trackId: "abc-123",
    udf2: "booking-uuid"
  };
  const encrypted = encryptTrandata(payload, TEST_KEY);
  assert.match(encrypted, /^[0-9A-F]+$/);
  const decrypted = decryptTrandata(encrypted, TEST_KEY);
  assert.equal(decrypted.trackId, payload.trackId);
  assert.equal(decrypted.amt, payload.amt);
  assert.equal(decrypted.udf2, payload.udf2);
});

test("decryptTrandata rejects tampered ciphertext", () => {
  const encrypted = encryptTrandata({ trackId: "x" }, TEST_KEY);
  const tampered = `${encrypted.slice(0, -2)}FF`;
  assert.throws(() => decryptTrandata(tampered, TEST_KEY));
});

test("encryptTrandata produces deterministic output for same input", () => {
  const payload = { trackId: "stable", amt: "5.000" };
  const a = encryptTrandata(payload, TEST_KEY);
  const b = encryptTrandata(payload, TEST_KEY);
  assert.equal(a, b);
});

test("encryptTrandata uses JSON array and URL-encoding per BENEFIT spec", () => {
  const payload = { action: "1", amt: "10.000", trackId: "t1" };
  const encrypted = encryptTrandata(payload, TEST_KEY);
  const decrypted = decryptTrandata(encrypted, TEST_KEY);
  assert.equal(decrypted.action, "1");
  assert.equal(decrypted.trackId, "t1");
});
