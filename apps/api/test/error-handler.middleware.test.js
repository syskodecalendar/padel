import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { ZodError, z } from "zod";
import { Prisma } from "../src/generated/prisma/index.js";
import { HttpError } from "../src/errors/httpError.js";
import { errorHandler, mapErrorForResponse } from "../src/middleware/errorHandler.js";
import { notFoundHandler } from "../src/middleware/notFoundHandler.js";

function buildApp() {
  const app = express();
  app.use(express.json({ strict: true }));
  app.get("/ok", (_req, res) => res.json({ ok: true }));
  app.get("/http-error", () => {
    throw HttpError.conflict("Court has bookings", "COURT_HAS_BOOKINGS");
  });
  app.get("/zod", () => {
    z.object({ id: z.string().uuid() }).parse({ id: "not-uuid" });
  });
  app.get("/prisma-fk", () => {
    const err = new Prisma.PrismaClientKnownRequestError("FK", {
      code: "P2003",
      clientVersion: "test",
      meta: {}
    });
    throw err;
  });
  app.post("/bad-json", (req, res) => res.json(req.body));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

test("mapErrorForResponse maps HttpError unchanged", () => {
  const err = HttpError.notFound("Court missing", "COURT_NOT_FOUND");
  const mapped = mapErrorForResponse(err);
  assert.equal(mapped.statusCode, 404);
  assert.equal(mapped.code, "COURT_NOT_FOUND");
});

test("mapErrorForResponse maps ZodError to 400", () => {
  let zodErr;
  try {
    z.object({ x: z.number() }).parse({ x: "nope" });
  } catch (error) {
    zodErr = error;
  }
  const mapped = mapErrorForResponse(zodErr);
  assert.equal(mapped.statusCode, 400);
  assert.equal(mapped.code, "VALIDATION_ERROR");
  assert.ok(mapped.details);
});

test("errorHandler returns JSON for HttpError without crashing", async () => {
  const app = buildApp();
  const res = await request(app).get("/http-error").expect(409);
  assert.equal(res.body.code, "COURT_HAS_BOOKINGS");
  assert.match(res.body.error, /bookings/i);
});

test("errorHandler returns JSON for Prisma FK violation", async () => {
  const app = buildApp();
  const res = await request(app).get("/prisma-fk").expect(409);
  assert.equal(res.body.code, "FOREIGN_KEY_VIOLATION");
});

test("errorHandler returns 404 for unknown routes", async () => {
  const app = buildApp();
  const res = await request(app).get("/does-not-exist").expect(404);
  assert.equal(res.body.code, "ROUTE_NOT_FOUND");
});

test("errorHandler returns VALIDATION_ERROR for HttpError.badRequest", async () => {
  const appWithValidation = express();
  appWithValidation.use(express.json());
  appWithValidation.get("/validate", () => {
    throw HttpError.badRequest("Request validation failed", "VALIDATION_ERROR", {
      details: { fieldErrors: { name: ["Required"] } }
    });
  });
  appWithValidation.use(errorHandler);

  const res = await request(appWithValidation).get("/validate").expect(400);
  assert.equal(res.body.code, "VALIDATION_ERROR");
  assert.ok(res.body.details);
});

test("errorHandler returns 400 for malformed JSON body", async () => {
  const app = buildApp();
  const res = await request(app)
    .post("/bad-json")
    .set("Content-Type", "application/json")
    .send("{ not valid json")
    .expect(400);
  assert.equal(res.body.code, "INVALID_JSON");
});
