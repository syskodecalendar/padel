import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const adminDist = fileURLToPath(new URL("../../Admin Panel/dist/", import.meta.url));

export function mountAdminFrontend(app, dist = adminDist) {
  const index = path.join(dist, "index.html");
  if (!existsSync(index)) throw new Error("Admin dashboard build is missing. Run npm run render:build before starting.");
  app.get("/", (_req, res) => res.redirect(302, "/admin/"));
  app.get(/^\/admin$/, (_req, res) => res.redirect(302, "/admin/"));
  app.use("/admin", express.static(dist, { index: false, dotfiles: "deny", maxAge: 0 }));
  app.get("/admin/*", (req, res, next) => {
    // Only HTML navigation gets the SPA fallback; missing assets remain 404s.
    if (!req.accepts("html") || path.extname(req.path) || req.path.split("/").some(part => part.startsWith("."))) return next();
    res.set("Cache-Control", "no-store");
    return res.sendFile(index);
  });
}
