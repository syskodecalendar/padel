import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCourtName } from "../src/services/courtNameService.js";

test("normalizeCourtName trims, collapses spaces, and lowercases", () => {
  assert.equal(normalizeCourtName("  Al-Seef   Court  "), "al-seef court");
  assert.equal(normalizeCourtName(""), "");
});
