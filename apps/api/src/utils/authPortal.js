/** @typedef {"admin" | "member"} AuthPortal */

/**
 * @param {import("express").Request} req
 * @returns {AuthPortal}
 */
export function getRequestAuthPortal(req) {
  const raw = String(req.headers["x-auth-portal"] ?? "").toLowerCase();
  return raw === "admin" ? "admin" : "member";
}
