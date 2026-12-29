import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";

test("GET /health returns ok", async () => {
  const response = await request(app).get("/health").expect(200);
  assert.equal(response.body.ok, true);
  assert.equal(response.body.service, "padel-api");
});
