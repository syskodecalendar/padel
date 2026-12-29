import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db.js";
import { getIdempotentResponse, storeIdempotentResponse } from "../src/services/idempotencyService.js";

test("storeIdempotentResponse accepts null clubId", async () => {
  const key = `test-null-club-${Date.now()}`;
  const operation = "test:idempotency:null-club";

  try {
    await storeIdempotentResponse({
      operation,
      key,
      clubId: null,
      responseJson: { ok: true },
      statusCode: 200
    });

    const stored = await getIdempotentResponse({ operation, key, clubId: null });
    assert.ok(stored);
    assert.equal(stored.statusCode, 200);
    assert.deepEqual(stored.responseJson, { ok: true });
  } finally {
    await prisma.idempotencyKey.deleteMany({ where: { operation, idempotencyKey: key } });
  }
});
