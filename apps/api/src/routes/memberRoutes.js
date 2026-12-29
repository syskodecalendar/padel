import { createRouter } from "../createRouter.js";
import { memberPatchSchema, memberProfilePatchSchema, memberWriteSchema } from "@padel/shared-types";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { HttpError } from "../errors/httpError.js";
import { parseOrThrow } from "../utils/parseRequest.js";
import { resolvePublicClubId } from "../services/aboutFacilityService.js";

const router = createRouter();

function withMemberPhone(user) {
  const preferences = user.memberProfile?.preferences ?? {};
  const preferencePhone = typeof preferences.phone === "string" ? preferences.phone : "";
  return {
    ...user,
    phone: user.phone ?? (preferencePhone || null)
  };
}

function serializeManagedUser(user) {
  const { passwordHash: _passwordHash, ...safe } = user;
  return withMemberPhone(safe);
}

router.get("/", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const clubId = req.user?.clubId ?? await resolvePublicClubId();
  const users = await prisma.user.findMany({
    where: clubId ? { clubId } : {},
    include: {
      memberProfile: true,
      guestProfile: true,
      memberships: { include: { plan: true } }
    },
    orderBy: { createdAt: "desc" }
  });
  res.json(users.map(serializeManagedUser));
});

router.post("/", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(memberWriteSchema, req.body ?? {});
  const clubId = req.user?.clubId ?? await resolvePublicClubId();
  const created = await prisma.user.create({
    data: {
      role: "MEMBER",
      fullName: body.fullName,
      email: body.email,
      phone: body.phone ?? null,
      clubId,
      memberProfile: {
        create: {
          skillLevel: body.skillLevel ?? null,
          status: body.status ?? "ACTIVE",
          preferences: {
            phone: body.phone ?? ""
          }
        }
      }
    },
    include: { memberProfile: true, memberships: { include: { plan: true } } }
  });
  res.status(201).json(serializeManagedUser(created));
});

router.patch("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(memberPatchSchema, req.body ?? {});
  const existing = await prisma.user.findUnique({
    where: { id: req.params.id },
    include: { memberProfile: true, memberships: { include: { plan: true } } }
  });
  if (!existing) throw HttpError.notFound("User not found", "USER_NOT_FOUND");

  const previousPrefs = (existing.memberProfile?.preferences ?? {});
  const nextPrefs = {
    ...previousPrefs,
    ...(body.phone !== undefined ? { phone: body.phone } : {})
  };

  const updated = await prisma.user.update({
    where: { id: existing.id },
    data: {
      fullName: body.fullName ?? existing.fullName,
      email: body.email ?? existing.email,
      ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
      memberProfile: existing.role === "MEMBER"
        ? {
            upsert: {
              create: {
                skillLevel: body.skillLevel ?? null,
                status: body.status ?? "ACTIVE",
                preferences: nextPrefs
              },
              update: {
                skillLevel: body.skillLevel ?? existing.memberProfile?.skillLevel ?? null,
                status: body.status ?? existing.memberProfile?.status ?? "ACTIVE",
                preferences: nextPrefs
              }
            }
          }
        : undefined
    },
    include: { memberProfile: true, guestProfile: true, memberships: { include: { plan: true } } }
  });
  res.json(serializeManagedUser(updated));
});

router.delete("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing) throw HttpError.notFound("User not found", "USER_NOT_FOUND");
  if (existing.role === "CLUB_ADMIN") {
    throw HttpError.conflict("Club admin accounts cannot be deleted from user management", "ADMIN_DELETE_FORBIDDEN");
  }

  const activeDependencies = await prisma.booking.count({ where: { userId: existing.id } });
  if (activeDependencies > 0) {
    throw HttpError.conflict("Member has bookings and cannot be deleted", "MEMBER_HAS_BOOKINGS");
  }
  await prisma.user.delete({ where: { id: existing.id } });
  res.status(204).send();
});

router.get("/me/profile", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    include: { memberProfile: true, guestProfile: true, memberships: { include: { plan: true } } }
  });
  res.json(user);
});

router.put("/me/profile", requireAuth, async (req, res) => {
  const body = parseOrThrow(memberProfilePatchSchema, req.body ?? {});
  const preferencePhone = body.preferences && typeof body.preferences.phone === "string"
    ? body.preferences.phone
    : undefined;
  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: {
      fullName: body.fullName,
      ...(preferencePhone !== undefined ? { phone: preferencePhone || null } : {}),
      memberProfile:
        req.user.role === "MEMBER"
          ? {
              upsert: {
                create: { skillLevel: body.skillLevel, preferences: body.preferences },
                update: { skillLevel: body.skillLevel, preferences: body.preferences }
              }
            }
          : undefined
    },
    include: { memberProfile: true, guestProfile: true }
  });
  res.json(withMemberPhone(user));
});

router.post("/:userId/memberships", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const { planId, startedAt, autoRenew } = req.body;
  const start = new Date(startedAt ?? Date.now());
  const plan = await prisma.membershipPlan.findUniqueOrThrow({ where: { id: planId } });

  const membership = await prisma.membership.create({
    data: {
      userId: req.params.userId,
      planId,
      startedAt: start,
      expiresAt: new Date(start.getTime() + plan.durationDays * 86400000),
      autoRenew: Boolean(autoRenew),
      renewalReminder: new Date(start.getTime() + (plan.durationDays - 7) * 86400000)
    },
    include: { plan: true }
  });

  res.status(201).json(membership);
});

router.patch("/:userId/memberships/:membershipId", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const existing = await prisma.membership.findFirst({
    where: { id: req.params.membershipId, userId: req.params.userId }
  });
  if (!existing) throw HttpError.notFound("Membership not found", "MEMBERSHIP_NOT_FOUND");
  const membership = await prisma.membership.update({
    where: { id: req.params.membershipId },
    data: req.body,
    include: { plan: true }
  });
  res.json(membership);
});

router.delete("/:userId/memberships/:membershipId", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  await prisma.membership.deleteMany({ where: { id: req.params.membershipId, userId: req.params.userId } });
  res.status(204).send();
});

router.get("/membership-plans", requireRole(["CLUB_ADMIN"]), async (_req, res) => {
  const plans = await prisma.membershipPlan.findMany({ orderBy: { amount: "asc" } });
  res.json(plans);
});

router.post("/membership-plans", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const plan = await prisma.membershipPlan.create({
    data: {
      name: req.body.name,
      durationDays: req.body.durationDays,
      amount: req.body.amount,
      benefits: req.body.benefits ?? {},
      isActive: req.body.isActive ?? true
    }
  });
  res.status(201).json(plan);
});

router.put("/membership-plans/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const plan = await prisma.membershipPlan.update({ where: { id: req.params.id }, data: req.body });
  res.json(plan);
});

router.delete("/membership-plans/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  await prisma.membershipPlan.update({ where: { id: req.params.id }, data: { isActive: false } });
  res.status(204).send();
});

export default router;
