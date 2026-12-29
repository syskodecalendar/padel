import { signAccessToken, getAccessCookieName } from "../../src/services/tokenService.js";

/**
 * @param {{ id: string; role: string; email: string }} user
 * @param {"admin" | "member"} [portal]
 */
export function portalAccessCookie(user, portal = "admin") {
  const token = signAccessToken(user);
  return `${getAccessCookieName(portal)}=${token}`;
}

/**
 * @param {{ id: string; role: string; email: string }} user
 * @param {"admin" | "member"} [portal]
 */
export function portalAuthHeaders(user, portal = "admin") {
  return {
    Cookie: [portalAccessCookie(user, portal)],
    "X-Auth-Portal": portal
  };
}

/** @param {{ id: string; role: string; email: string }} user */
export function adminAuthHeaders(user) {
  return portalAuthHeaders(user, "admin");
}

/** @param {{ id: string; role: string; email: string }} user */
export function memberAuthHeaders(user) {
  return portalAuthHeaders(user, "member");
}
