import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../db.js";
import { HttpError } from "../errors/httpError.js";
import { findUserByEmail, hashPassword, normalizeEmail, registerMember, updateUserProfile } from "./authService.js";
import { signRegistrationToken, verifyRegistrationToken, signPasswordResetToken, verifyPasswordResetToken } from "./tokenService.js";
import { sendPasswordResetOtpEmail, sendRegistrationOtpEmail, sendEmailChangeOtpEmail } from "./emailTemplates.js";

const OTP_TTL_MS = 15 * 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MIN_RESEND_MS = OTP_RESEND_COOLDOWN_MS;

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

async function hashOtpCode(code) {
  return bcrypt.hash(code, 10);
}

async function verifyOtpCode(code, codeHash) {
  return bcrypt.compare(code, codeHash);
}

async function invalidateActiveOtps(email, purpose) {
  await prisma.authOtp.updateMany({
    where: { email, purpose, consumedAt: null },
    data: { consumedAt: new Date() }
  });
}

async function createOtp({ email, purpose, payload }) {
  const normalized = normalizeEmail(email);
  const recent = await prisma.authOtp.findFirst({
    where: { email: normalized, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" }
  });
  if (recent && Date.now() - recent.createdAt.getTime() < MIN_RESEND_MS) {
    const retryAfterSeconds = Math.ceil(
      (MIN_RESEND_MS - (Date.now() - recent.createdAt.getTime())) / 1000
    );
    throw HttpError.badRequest("Please wait before requesting another code", "OTP_RATE_LIMIT", {
      retryAfterSeconds
    });
  }

  await invalidateActiveOtps(normalized, purpose);
  const code = generateOtpCode();
  const record = await prisma.authOtp.create({
    data: {
      email: normalized,
      purpose,
      codeHash: await hashOtpCode(code),
      payload: payload ?? undefined,
      expiresAt: new Date(Date.now() + OTP_TTL_MS)
    }
  });
  return { code, record };
}

async function verifyOtp({ email, purpose, code }) {
  const normalized = normalizeEmail(email);
  const record = await prisma.authOtp.findFirst({
    where: { email: normalized, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" }
  });
  if (!record) {
    throw HttpError.badRequest("Invalid or expired code", "OTP_INVALID");
  }
  if (record.expiresAt.getTime() < Date.now()) {
    throw HttpError.badRequest("Code has expired", "OTP_EXPIRED");
  }
  if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
    throw HttpError.badRequest("Too many attempts", "OTP_LOCKED");
  }

  const ok = await verifyOtpCode(code, record.codeHash);
  if (!ok) {
    await prisma.authOtp.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } }
    });
    throw HttpError.badRequest("Invalid or expired code", "OTP_INVALID");
  }

  await prisma.authOtp.update({
    where: { id: record.id },
    data: { consumedAt: new Date() }
  });
  return record;
}

export async function sendRegisterOtp({ email, fullName, skillLevel, phone }) {
  const normalized = normalizeEmail(email);
  const existing = await findUserByEmail(normalized);
  if (existing) {
    throw HttpError.conflict(
      "An account with this email already exists. Please log in instead.",
      "EMAIL_EXISTS"
    );
  }
  const { code } = await createOtp({
    email: normalized,
    purpose: "REGISTER",
    payload: { fullName, skillLevel: skillLevel ?? null, phone: phone ?? null }
  });
  await sendRegistrationOtpEmail({ to: normalized, code, fullName });
  return { ok: true, retryAfterSeconds: Math.ceil(MIN_RESEND_MS / 1000) };
}

export async function resendRegisterOtp({ email, fullName, skillLevel }) {
  return sendRegisterOtp({ email, fullName, skillLevel });
}

export async function verifyRegisterOtpOnly({ email, code }) {
  const normalized = normalizeEmail(email);
  const record = await verifyOtp({ email: normalized, purpose: "REGISTER", code });
  const existing = await findUserByEmail(normalized);
  if (existing) {
    throw HttpError.conflict(
      "An account with this email already exists. Please log in instead.",
      "EMAIL_EXISTS"
    );
  }
  const payload = record.payload && typeof record.payload === "object" ? record.payload : {};
  return {
    registrationToken: signRegistrationToken({
      email: normalized,
      fullName: payload.fullName ?? "Member",
      phone: payload.phone ?? null,
      skillLevel: payload.skillLevel ?? null
    })
  };
}

export async function completeRegister({ registrationToken, password }) {
  let claims;
  try {
    claims = verifyRegistrationToken(registrationToken);
  } catch {
    throw HttpError.badRequest(
      "Registration session expired. Please verify your email again.",
      "REGISTRATION_SESSION_EXPIRED"
    );
  }
  return registerMember({
    email: claims.email,
    password,
    fullName: claims.fullName ?? "Member",
    skillLevel: claims.skillLevel ?? undefined,
    phone: claims.phone ?? undefined
  });
}

export async function verifyRegisterOtp({ email, code, password, fullName, skillLevel, phone }) {
  const normalized = normalizeEmail(email);
  const record = await verifyOtp({ email: normalized, purpose: "REGISTER", code });
  const existing = await findUserByEmail(normalized);
  if (existing) {
    throw HttpError.conflict(
      "An account with this email already exists. Please log in instead.",
      "EMAIL_EXISTS"
    );
  }
  const payload = record.payload && typeof record.payload === "object" ? record.payload : {};
  const resolvedName = fullName ?? payload.fullName ?? "Member";
  const resolvedSkill = skillLevel ?? payload.skillLevel ?? undefined;
  const resolvedPhone = phone ?? payload.phone ?? undefined;
  return registerMember({
    email: normalized,
    password,
    fullName: resolvedName,
    skillLevel: resolvedSkill,
    phone: resolvedPhone
  });
}

export async function sendForgotPasswordOtp({ email }) {
  const normalized = normalizeEmail(email);
  const user = await findUserByEmail(normalized);
  if (user) {
    const { code } = await createOtp({ email: normalized, purpose: "PASSWORD_RESET" });
    await sendPasswordResetOtpEmail({ to: normalized, code });
  }
  return { ok: true, retryAfterSeconds: Math.ceil(MIN_RESEND_MS / 1000) };
}

export async function verifyForgotPasswordOtpOnly({ email, code }) {
  const normalized = normalizeEmail(email);
  await verifyOtp({ email: normalized, purpose: "PASSWORD_RESET", code });
  const user = await findUserByEmail(normalized);
  if (!user) {
    throw HttpError.notFound("User not found", "USER_NOT_FOUND");
  }
  return {
    resetToken: signPasswordResetToken({ email: normalized })
  };
}

export async function completePasswordReset({ resetToken, newPassword }) {
  let claims;
  try {
    claims = verifyPasswordResetToken(resetToken);
  } catch {
    throw HttpError.badRequest(
      "Password reset session expired. Please verify your email again.",
      "RESET_SESSION_EXPIRED"
    );
  }
  const user = await findUserByEmail(claims.email);
  if (!user) {
    throw HttpError.notFound("User not found", "USER_NOT_FOUND");
  }
  const passwordHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash }
  });
  return { ok: true };
}

export async function resetPasswordWithOtp({ email, code, newPassword }) {
  const normalized = normalizeEmail(email);
  await verifyOtp({ email: normalized, purpose: "PASSWORD_RESET", code });
  const user = await findUserByEmail(normalized);
  if (!user) {
    throw HttpError.notFound("User not found", "USER_NOT_FOUND");
  }
  const passwordHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash }
  });
  return { ok: true };
}

export async function sendEmailChangeOtp({ userId, newEmail }) {
  const normalized = normalizeEmail(newEmail);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw HttpError.notFound("User not found", "USER_NOT_FOUND");
  }
  if (normalizeEmail(user.email) === normalized) {
    throw HttpError.badRequest("New email must be different from your current email", "EMAIL_UNCHANGED");
  }
  const taken = await findUserByEmail(normalized);
  if (taken) {
    throw HttpError.conflict(
      "An account with this email already exists. Please log in instead.",
      "EMAIL_EXISTS"
    );
  }
  const { code } = await createOtp({
    email: normalized,
    purpose: "EMAIL_CHANGE",
    payload: { userId, fullName: user.fullName }
  });
  await sendEmailChangeOtpEmail({ to: normalized, code, fullName: user.fullName });
  return { ok: true, retryAfterSeconds: Math.ceil(MIN_RESEND_MS / 1000) };
}

export async function verifyEmailChangeOtp({ userId, newEmail, code, fullName }) {
  const normalized = normalizeEmail(newEmail);
  const record = await verifyOtp({ email: normalized, purpose: "EMAIL_CHANGE", code });
  const payload = record.payload && typeof record.payload === "object" ? record.payload : {};
  if (payload.userId !== userId) {
    throw HttpError.badRequest("Invalid or expired code", "OTP_INVALID");
  }
  const resolvedName = fullName ?? payload.fullName;
  const user = await updateUserProfile({
    userId,
    fullName: resolvedName,
    email: normalized
  });
  return { user };
}
