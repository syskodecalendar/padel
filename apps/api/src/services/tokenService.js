import crypto from "crypto";
import jwt from "jsonwebtoken";

/** @typedef {"admin" | "member"} AuthPortal */

export const AUTH_PORTALS = {
  admin: {
    access: "pc_admin_access_token",
    refresh: "pc_admin_refresh_token"
  },
  member: {
    access: "pc_member_access_token",
    refresh: "pc_member_refresh_token"
  }
};

const LEGACY_ACCESS_COOKIE = "pc_access_token";
const LEGACY_REFRESH_COOKIE = "pc_refresh_token";

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? "dev-access-secret";
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET ?? "dev-refresh-secret";
const REGISTRATION_SECRET = process.env.JWT_REGISTRATION_SECRET ?? ACCESS_SECRET;

/** @param {string | undefined | null} portal */
export function resolveAuthPortal(portal) {
  return portal === "admin" ? "admin" : "member";
}

/** @param {AuthPortal} portal */
export function getAccessCookieName(portal) {
  return AUTH_PORTALS[resolveAuthPortal(portal)].access;
}

/** @param {AuthPortal} portal */
export function getRefreshCookieName(portal) {
  return AUTH_PORTALS[resolveAuthPortal(portal)].refresh;
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function signAccessToken(user, sessionId) {
  return jwt.sign(
    { role: user.role, email: user.email, ...(sessionId ? { sid: sessionId } : {}) },
    ACCESS_SECRET,
    { subject: user.id, expiresIn: process.env.ACCESS_TOKEN_TTL ?? "15m" }
  );
}

export function signRefreshToken(user, sessionId) {
  return jwt.sign(
    { sid: sessionId, role: user.role },
    REFRESH_SECRET,
    { subject: user.id, jwtid: crypto.randomUUID(), expiresIn: `${Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 14)}d` }
  );
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, REFRESH_SECRET);
}

export function signRegistrationToken({ email, fullName, phone, skillLevel }) {
  return jwt.sign(
    {
      purpose: "REGISTER",
      email,
      fullName,
      phone: phone ?? null,
      skillLevel: skillLevel ?? null
    },
    REGISTRATION_SECRET,
    { expiresIn: "30m" }
  );
}

export function verifyRegistrationToken(token) {
  const payload = jwt.verify(token, REGISTRATION_SECRET);
  if (payload?.purpose !== "REGISTER" || !payload?.email) {
    const error = new Error("Invalid or expired registration session");
    error.statusCode = 400;
    throw error;
  }
  return payload;
}

export function signPasswordResetToken({ email }) {
  return jwt.sign(
    { purpose: "PASSWORD_RESET", email },
    REGISTRATION_SECRET,
    { expiresIn: "30m" }
  );
}

export function verifyPasswordResetToken(token) {
  const payload = jwt.verify(token, REGISTRATION_SECRET);
  if (payload?.purpose !== "PASSWORD_RESET" || !payload?.email) {
    const error = new Error("Invalid or expired password reset session");
    error.statusCode = 400;
    throw error;
  }
  return payload;
}

function cookieBaseOptions() {
  const secure = String(process.env.COOKIE_SECURE ?? "false") === "true";
  return {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/"
  };
}

export function setAuthCookies(res, { accessToken, refreshToken }, portal) {
  const names = AUTH_PORTALS[resolveAuthPortal(portal)];
  const base = cookieBaseOptions();

  res.cookie(names.access, accessToken, {
    ...base,
    maxAge: 15 * 60 * 1000
  });

  res.cookie(names.refresh, refreshToken, {
    ...base,
    maxAge: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 14) * 24 * 60 * 60 * 1000
  });
}

export function clearAuthCookies(res, portal) {
  const names = AUTH_PORTALS[resolveAuthPortal(portal)];
  const base = { path: "/" };
  res.clearCookie(names.access, base);
  res.clearCookie(names.refresh, base);
}

export function clearAllAuthCookies(res) {
  clearAuthCookies(res, "admin");
  clearAuthCookies(res, "member");
  const base = { path: "/" };
  res.clearCookie(LEGACY_ACCESS_COOKIE, base);
  res.clearCookie(LEGACY_REFRESH_COOKIE, base);
}

export function getRefreshCookie(req, portal) {
  if (req.isMobileApi) return typeof req.body?.refreshToken === "string" ? req.body.refreshToken : undefined;
  return req.cookies?.[getRefreshCookieName(portal)];
}
