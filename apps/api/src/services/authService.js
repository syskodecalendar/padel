import bcrypt from "bcryptjs";
import { prisma } from "../db.js";
import { HttpError } from "../errors/httpError.js";
import { resolvePublicClubId } from "./aboutFacilityService.js";
import { mobileAuthFields } from "../middleware/mobileTransport.js";
import {
  clearAllAuthCookies,
  clearAuthCookies,
  getRefreshCookie,
  hashToken,
  setAuthCookies,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken
} from "./tokenService.js";

const REFRESH_DAYS = Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 14);

function getExpiryDate() {
  return new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000);
}

export async function hashPassword(plainPassword) {
  return bcrypt.hash(String(plainPassword), 12);
}

export function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

export async function findUserByEmail(email) {
  const normalized = normalizeEmail(email);
  return prisma.user.findFirst({
    where: { email: { equals: normalized, mode: "insensitive" } }
  });
}

export async function registerMember({ email, password, fullName, skillLevel, phone }) {
  const normalizedEmail = normalizeEmail(email);
  const existing = await findUserByEmail(normalizedEmail);
  if (existing) {
    throw HttpError.conflict(
      "An account with this email already exists. Please log in instead.",
      "EMAIL_EXISTS"
    );
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const clubId = await resolvePublicClubId();
  return prisma.user.create({
    data: {
      email: normalizedEmail,
      fullName,
      phone: phone ? String(phone).trim() : null,
      role: "MEMBER",
      passwordHash,
      clubId,
      memberProfile: skillLevel ? { create: { skillLevel } } : { create: {} }
    },
    include: { memberProfile: true }
  });
}

export async function loginWithPassword({ email, password, ipAddress, userAgent }) {
  const user = await findUserByEmail(email);
  if (!user?.passwordHash) {
    const error = new Error("Invalid credentials");
    error.statusCode = 401;
    throw error;
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const error = new Error("Invalid credentials");
    error.statusCode = 401;
    throw error;
  }

  const session = await prisma.authSession.create({
    data: {
      userId: user.id,
      refreshTokenHash: "pending",
      userAgent,
      ipAddress,
      expiresAt: getExpiryDate()
    }
  });

  const accessToken = signAccessToken(user, session.id);
  const refreshToken = signRefreshToken(user, session.id);

  await prisma.authSession.update({
    where: { id: session.id },
    data: { refreshTokenHash: hashToken(refreshToken) }
  });

  return { user, accessToken, refreshToken, sessionId: session.id };
}

export async function refreshSession(req, portal) {
  const refreshToken = getRefreshCookie(req, portal);
  if (!refreshToken) return null;

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    return null;
  }

  const session = await prisma.authSession.findUnique({
    where: { id: payload.sid },
    include: { user: true }
  });

  if (
    !session ||
    session.userId !== payload.sub ||
    session.status !== "ACTIVE" ||
    session.expiresAt < new Date() ||
    session.refreshTokenHash !== hashToken(refreshToken)
  ) {
    return null;
  }

  const accessToken = signAccessToken(session.user, session.id);
  const newRefreshToken = signRefreshToken(session.user, session.id);
  const rotated = await prisma.authSession.updateMany({
    where: { id: session.id, status: "ACTIVE", refreshTokenHash: hashToken(refreshToken) },
    data: { refreshTokenHash: hashToken(newRefreshToken), updatedAt: new Date() }
  });
  if (rotated.count !== 1) return null;

  return { user: session.user, accessToken, refreshToken: newRefreshToken };
}

export async function logoutSingleSession(req, portal) {
  const refreshToken = getRefreshCookie(req, portal);
  if (!refreshToken) return;
  try {
    const payload = verifyRefreshToken(refreshToken);
    await prisma.authSession.updateMany({
      where: { id: payload.sid, userId: payload.sub, refreshTokenHash: hashToken(refreshToken) },
      data: { status: "REVOKED", revokedAt: new Date() }
    });
  } catch {
    // no-op
  }
}

export async function logoutAllSessions(userId) {
  await prisma.authSession.updateMany({
    where: { userId, status: "ACTIVE" },
    data: { status: "REVOKED", revokedAt: new Date() }
  });
}

export function applyAuthCookies(res, tokens, portal) {
  const fields = mobileAuthFields(res, tokens);
  if (fields) return fields;
  setAuthCookies(res, tokens, portal);
  return {};
}

export function clearCookies(res, portal) {
  if (res.locals.mobileApi) return;
  clearAuthCookies(res, portal);
}

export function clearAllCookies(res) {
  if (res.locals.mobileApi) return;
  clearAllAuthCookies(res);
}

export async function updateUserProfile({ userId, fullName, email, phone }) {
  const normalizedEmail = normalizeEmail(email);
  const taken = await prisma.user.findFirst({
    where: {
      email: { equals: normalizedEmail, mode: "insensitive" },
      NOT: { id: userId }
    }
  });
  if (taken) {
    throw HttpError.conflict(
      "An account with this email already exists. Please log in instead.",
      "EMAIL_EXISTS"
    );
  }
  return prisma.user.update({
    where: { id: userId },
    data: {
      fullName,
      email: normalizedEmail,
      ...(phone !== undefined ? { phone: phone || null } : {})
    },
    select: { id: true, email: true, role: true, fullName: true, phone: true, avatarFileId: true }
  });
}

export async function changeUserPassword({ userId, currentPassword, newPassword }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.passwordHash) {
    throw HttpError.badRequest("Password login is not enabled for this account", "PASSWORD_NOT_ENABLED");
  }
  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) {
    throw HttpError.unauthorized("Current password is incorrect", "INVALID_PASSWORD");
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash }
  });
}
