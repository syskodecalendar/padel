import jwt from "jsonwebtoken";
import { prisma } from "../db.js";
import { AUTH_PORTALS } from "../services/tokenService.js";
import { getRequestAuthPortal } from "../utils/authPortal.js";

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? "dev-access-secret";

const userSelect = {
  id: true,
  email: true,
  role: true,
  fullName: true,
  clubId: true,
  phone: true,
  avatarFileId: true,
  adminPermission: { select: { status: true, permissions: true } }
};

async function loadUserFromAccessToken(token, requireSession = false) {
  try {
    const payload = jwt.verify(token, ACCESS_SECRET);
    if (requireSession) {
      if (typeof payload.sid !== "string") return null;
      const session = await prisma.authSession.findUnique({ where: { id: payload.sid } });
      if (!session || session.userId !== payload.sub || session.status !== "ACTIVE" ||
          session.expiresAt <= new Date()) return null;
    }
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: userSelect
    });
    return user ?? null;
  } catch {
    return null;
  }
}

export async function attachCurrentUser(req, _res, next) {
  if (req.isMobileApi) {
    const match = /^Bearer (\S+)$/i.exec(String(req.headers.authorization ?? ""));
    req.user = match ? await loadUserFromAccessToken(match[1], true) : null;
    return next();
  }
  const portalHeader = String(req.headers["x-auth-portal"] ?? "").toLowerCase();
  const portals =
    portalHeader === "admin" || portalHeader === "member"
      ? [getRequestAuthPortal(req)]
      // <img> and other subresource requests omit X-Auth-Portal — try admin, then member.
      : ["admin", "member"];

  for (const portal of portals) {
    const token = req.cookies?.[AUTH_PORTALS[portal].access];
    if (!token) continue;
    const user = await loadUserFromAccessToken(token);
    if (user) {
      req.user = user;
      return next();
    }
  }

  req.user = null;
  return next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ code: "SESSION_EXPIRED", error: "Authentication required" });
  }
  return next();
}

export function requireRole(roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ code: "SESSION_EXPIRED", error: "Authentication required" });
    }
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    next();
  };
}
