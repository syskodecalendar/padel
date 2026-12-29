import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { HttpError } from "../src/errors/httpError.js";
import { parseOrThrow } from "../src/utils/parseRequest.js";
import { mapErrorForResponse } from "../src/middleware/errorHandler.js";

test("parseOrThrow returns parsed data on success", () => {
  const schema = z.object({ name: z.string().min(1) });
  const data = parseOrThrow(schema, { name: "Court A" });
  assert.equal(data.name, "Court A");
});

test("parseOrThrow throws HttpError with VALIDATION_ERROR on failure", () => {
  const schema = z.object({ name: z.string().min(1) });
  assert.throws(
    () => parseOrThrow(schema, {}),
    (error) => {
      assert.ok(error instanceof HttpError);
      assert.equal(error.statusCode, 400);
      assert.equal(error.code, "VALIDATION_ERROR");
      assert.ok(error.details);
      return true;
    }
  );
});

test("mapErrorForResponse maps parseOrThrow HttpError unchanged", () => {
  let err;
  try {
    parseOrThrow(z.object({ id: z.string().uuid() }), { id: "bad" });
  } catch (error) {
    err = error;
  }
  const mapped = mapErrorForResponse(err);
  assert.equal(mapped.code, "VALIDATION_ERROR");
  assert.equal(mapped.statusCode, 400);
});
