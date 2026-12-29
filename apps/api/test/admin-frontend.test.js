import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { mountAdminFrontend } from "../src/adminFrontend.js";

test("admin HTML routes, assets, and SPA refresh coexist with API 404s", async () => {
  const dist = mkdtempSync(path.join(tmpdir(), "padel-admin-"));
  try {
    mkdirSync(path.join(dist, "assets"));
    writeFileSync(path.join(dist, "index.html"), '<html><body><div id="root">Admin UI</div></body></html>');
    writeFileSync(path.join(dist, "assets/app.js"), "window.adminLoaded=true;");
    writeFileSync(path.join(dist, ".env"), "DO_NOT_SERVE=private");
    const app = express();
    app.get("/api/example", (_req, res) => res.json({ api: true }));
    mountAdminFrontend(app, dist);
    app.use((_req, res) => res.status(404).json({ error: "Not found" }));
    await request(app).get("/").expect(302).expect("Location", "/admin/");
    await request(app).get("/admin").expect(302).expect("Location", "/admin/");
    for (const route of ["/admin/", "/admin/login", "/admin/dashboard", "/admin/bookings", "/admin/reports/revenue"]) {
      const result = await request(app).get(route).set("Accept", "text/html").expect(200);
      assert.match(result.headers["content-type"], /html/);
      assert.match(result.text, /Admin UI/);
      assert.equal(result.headers["cache-control"], "no-store");
    }
    await request(app).get("/admin/assets/app.js").expect(200).expect(/adminLoaded/);
    await request(app).get("/admin/assets/missing.js").set("Accept", "text/html").expect(404);
    await request(app).get("/admin/.env").expect(404);
    await request(app).get("/api/example").expect(200, { api: true });
    await request(app).get("/api/missing").expect(404).expect("Content-Type", /json/);
  } finally { rmSync(dist, { recursive: true, force: true }); }
});

test("startup fails with a useful message if the dashboard has not been built", () => {
  assert.throws(() => mountAdminFrontend(express(), "/missing-padel-admin-build"), /Run npm run render:build/);
});
