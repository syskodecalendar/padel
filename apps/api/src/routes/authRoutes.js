import { createRouter } from "../createRouter.js";
import { prisma } from "../db.js";
import {
  applyAuthCookies,
  changeUserPassword,
  clearAllCookies,
  clearCookies,
  loginWithPassword,
  logoutAllSessions,
  logoutSingleSession,
  refreshSession,
  updateUserProfile
} from "../services/authService.js";
import { resolvePublicClubId } from "../services/aboutFacilityService.js";
import { getRequestAuthPortal } from "../utils/authPortal.js";
import { requireAuth } from "../middleware/auth.js";
import { decodeAdminPermissions } from "../utils/adminPermissionCodec.js";
import {
  assertLoginAllowed,
  clearLoginFailure,
  markLoginFailure
} from "../services/loginAttemptService.js";
import { changePasswordSchema, loginSchema, updateProfileSchema } from "../validators/authSchemas.js";
import {
  forgotPasswordSendOtpSchema,
  forgotPasswordVerifyOtpSchema,
  registerCompleteSchema,
  registerResendOtpSchema,
  registerSendOtpSchema,
  registerVerifyOtpOnlySchema,
  registerVerifyOtpSchema,
  resetPasswordCompleteSchema,
  resetPasswordOtpSchema,
  emailChangeSendOtpSchema,
  emailChangeVerifyOtpSchema
} from "@padel/shared-types";
import { parseOrThrow } from "../utils/parseRequest.js";
import { writeAuditLog } from "../services/auditService.js";
import {
  resetPasswordWithOtp,
  sendForgotPasswordOtp,
  verifyForgotPasswordOtpOnly,
  completePasswordReset,
  resendRegisterOtp,
  sendRegisterOtp,
  verifyRegisterOtp,
  verifyRegisterOtpOnly,
  completeRegister,
  sendEmailChangeOtp,
  verifyEmailChangeOtp
} from "../services/authOtpService.js";

const router = createRouter();

router.post("/register", async (_req, res) => {
  return res.status(410).json({
    error: "Direct registration is disabled. Use POST /api/auth/register/send-otp and /api/auth/register/verify."
  });
});

router.post("/register/send-otp", async (req, res, next) => {
  try {
    const body = parseOrThrow(registerSendOtpSchema, req.body ?? {});
    const result = await sendRegisterOtp(body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/register/resend-otp", async (req, res, next) => {
  try {
    const body = parseOrThrow(registerResendOtpSchema, req.body ?? {});
    const result = await resendRegisterOtp(body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/register/verify-otp", async (req, res, next) => {
  try {
    const body = parseOrThrow(registerVerifyOtpOnlySchema, req.body ?? {});
    const result = await verifyRegisterOtpOnly(body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/register/complete", async (req, res, next) => {
  try {
    const body = parseOrThrow(registerCompleteSchema, req.body ?? {});
    const user = await completeRegister(body);
    await writeAuditLog({
      userId: user.id,
      action: "REGISTER",
      entityType: "User",
      entityId: user.id,
      payload: { role: user.role }
    });
    const { user: sessionUser, accessToken, refreshToken } = await loginWithPassword({
      email: user.email,
      password: body.password,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"] ?? null
    });
    const portal = getRequestAuthPortal(req);
    const authFields = applyAuthCookies(res, { accessToken, refreshToken }, portal);
    return res.status(201).json({
      code: "AUTHENTICATED",
      ...authFields,
      user: {
        id: sessionUser.id,
        email: sessionUser.email,
        role: sessionUser.role,
        fullName: sessionUser.fullName,
        memberProfile: user.memberProfile ?? null
      }
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/register/verify", async (req, res, next) => {
  try {
    const body = parseOrThrow(registerVerifyOtpSchema, req.body ?? {});
    const user = await verifyRegisterOtp(body);
    await writeAuditLog({
      userId: user.id,
      action: "REGISTER",
      entityType: "User",
      entityId: user.id,
      payload: { role: user.role }
    });
    const { user: sessionUser, accessToken, refreshToken } = await loginWithPassword({
      email: body.email,
      password: body.password,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"] ?? null
    });
    const portal = getRequestAuthPortal(req);
    const authFields = applyAuthCookies(res, { accessToken, refreshToken }, portal);
    return res.status(201).json({
      code: "AUTHENTICATED",
      ...authFields,
      user: {
        id: sessionUser.id,
        email: sessionUser.email,
        role: sessionUser.role,
        fullName: sessionUser.fullName,
        memberProfile: user.memberProfile ?? null
      }
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { email, password } = parsed.data;

  try {
    assertLoginAllowed(email, req.ip);
    const { user, accessToken, refreshToken } = await loginWithPassword({
      email,
      password,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"] ?? null
    });
    clearLoginFailure(email, req.ip);
    const portal = getRequestAuthPortal(req);
    const authFields = applyAuthCookies(res, { accessToken, refreshToken }, portal);
    await writeAuditLog({
      userId: user.id,
      action: "LOGIN",
      entityType: "AuthSession",
      payload: { ipAddress: req.ip }
    });
    return res.json({
      code: "AUTHENTICATED",
      ...authFields,
      user: { id: user.id, email: user.email, role: user.role, fullName: user.fullName }
    });
  } catch (error) {
    if (error.statusCode === 401) {
      markLoginFailure(email, req.ip);
    }
    return next(error);
  }
});

router.post("/refresh", async (req, res) => {
  const portal = getRequestAuthPortal(req);
  const refreshed = await refreshSession(req, portal);
  if (!refreshed) {
    clearCookies(res, portal);
    return res.status(401).json({ code: "SESSION_EXPIRED", error: "Session timed out" });
  }
  const authFields = applyAuthCookies(res, { accessToken: refreshed.accessToken, refreshToken: refreshed.refreshToken }, portal);
  return res.json({
    code: "TOKEN_REFRESHED",
    ...authFields,
    user: {
      id: refreshed.user.id,
      email: refreshed.user.email,
      role: refreshed.user.role,
      fullName: refreshed.user.fullName
    }
  });
});

router.post("/logout", async (req, res) => {
  const portal = getRequestAuthPortal(req);
  await logoutSingleSession(req, portal);
  clearCookies(res, portal);
  await writeAuditLog({
    userId: req.user?.id ?? null,
    action: "LOGOUT",
    entityType: "AuthSession"
  });
  return res.json({ code: "LOGGED_OUT" });
});

router.post("/logout-all", requireAuth, async (req, res) => {
  await logoutAllSessions(req.user.id);
  clearAllCookies(res);
  return res.json({ code: "LOGGED_OUT_ALL" });
});

router.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: {
      id: true,
      email: true,
      role: true,
      fullName: true,
      clubId: true,
      phone: true,
      avatarFileId: true,
      adminPermission: { select: { status: true, permissions: true } }
    }
  });
  if (!user) return res.status(404).json({ error: "User not found" });
  const avatar = user.avatarFileId
    ? { id: user.avatarFileId }
    : await prisma.fileAsset.findFirst({
      where: {
        ownerType: "USER_AVATAR",
        ownerId: req.user.id,
        deletedAt: null
      },
      orderBy: { createdAt: "desc" },
      select: { id: true }
    });

  let adminAccess = null;
  if (user.role === "CLUB_ADMIN") {
    if (user.adminPermission) {
      const decoded = decodeAdminPermissions(user.adminPermission.permissions);
      adminAccess = {
        status: user.adminPermission.status,
        pageKeys: decoded.pages,
        roleLabel: decoded.roleLabel,
        scopes: decoded.scopes
      };
    } else {
      adminAccess = { status: "ACTIVE", pageKeys: null, roleLabel: "Super Admin", scopes: null };
    }
  }

  const { adminPermission: _ap, ...rest } = user;
  return res.json({
    user: {
      ...rest,
      avatarFileId: avatar?.id ?? null,
      adminAccess
    }
  });
});

router.patch("/me", requireAuth, async (req, res, next) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const user = await updateUserProfile({ userId: req.user.id, ...parsed.data });
    await writeAuditLog({
      userId: req.user.id,
      action: "PROFILE_UPDATE",
      entityType: "User",
      entityId: req.user.id,
      payload: { fields: ["fullName", "email"] }
    });
    return res.json({ user });
  } catch (error) {
    next(error);
  }
});

router.post("/email-change/send-otp", requireAuth, async (req, res, next) => {
  try {
    const body = parseOrThrow(emailChangeSendOtpSchema, req.body ?? {});
    const result = await sendEmailChangeOtp({ userId: req.user.id, newEmail: body.newEmail });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/email-change/verify", requireAuth, async (req, res, next) => {
  try {
    const body = parseOrThrow(emailChangeVerifyOtpSchema, req.body ?? {});
    const { user } = await verifyEmailChangeOtp({
      userId: req.user.id,
      newEmail: body.newEmail,
      code: body.code,
      fullName: body.fullName
    });
    await writeAuditLog({
      userId: req.user.id,
      action: "PROFILE_UPDATE",
      entityType: "User",
      entityId: req.user.id,
      payload: { fields: ["fullName", "email"], emailVerified: true }
    });
    return res.json({ user });
  } catch (error) {
    return next(error);
  }
});

router.post("/change-password", requireAuth, async (req, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    await changeUserPassword({
      userId: req.user.id,
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.newPassword
    });
    await writeAuditLog({
      userId: req.user.id,
      action: "PASSWORD_CHANGE",
      entityType: "User",
      entityId: req.user.id,
      payload: {}
    });
    return res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.post("/forgot-password/send-otp", async (req, res, next) => {
  try {
    const body = parseOrThrow(forgotPasswordSendOtpSchema, req.body ?? {});
    const result = await sendForgotPasswordOtp(body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/forgot-password/verify-otp", async (req, res, next) => {
  try {
    const body = parseOrThrow(forgotPasswordVerifyOtpSchema, req.body ?? {});
    const result = await verifyForgotPasswordOtpOnly(body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.post("/forgot-password", async (req, res) => {
  return res.status(410).json({ error: "Use POST /api/auth/forgot-password/send-otp" });
});

router.post("/reset-password/complete", async (req, res, next) => {
  try {
    const body = parseOrThrow(resetPasswordCompleteSchema, req.body ?? {});
    await completePasswordReset(body);
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

router.post("/reset-password", async (req, res, next) => {
  try {
    const body = parseOrThrow(resetPasswordOtpSchema, req.body ?? {});
    await resetPasswordWithOtp(body);
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

router.post("/register-member", async (req, res) => {
  return res.status(410).json({ error: "Use /api/auth/register" });
});

router.post("/register-guest", async (req, res) => {
  const { email, fullName, emailVerified } = req.body;
  if (!email || !fullName) return res.status(400).json({ error: "Email and fullName are required" });

  const clubId = await resolvePublicClubId();
  const user = await prisma.user.create({
    data: {
      email,
      fullName,
      role: "GUEST",
      clubId,
      guestProfile: { create: { emailVerified: Boolean(emailVerified) } }
    },
    include: { guestProfile: true }
  });

  return res.status(201).json(user);
});

export default router;
