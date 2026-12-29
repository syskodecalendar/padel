import { createRouter } from "../createRouter.js";
import { prisma } from "../db.js";
import { requireRole } from "../middleware/auth.js";
import { writeAuditLog } from "../services/auditService.js";
import { hashPassword } from "../services/authService.js";
import { decodeAdminPermissions, encodeAdminPermissions } from "../utils/adminPermissionCodec.js";

const router = createRouter();

function getClubId(req) {
  return req.user?.clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
}

function serializeAdminUser(user) {
  if (!user.adminPermission) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone ?? "",
      role: user.role,
      roleLabel: "Super Admin",
      status: "ACTIVE",
      permissions: null,
      scopes: null,
      createdAt: user.createdAt,
      lastLoginAt: user.sessions?.[0]?.createdAt ?? null
    };
  }
  const decoded = decodeAdminPermissions(user.adminPermission.permissions);
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone ?? "",
    role: user.role,
    roleLabel: decoded.roleLabel,
    status: user.adminPermission?.status ?? "ACTIVE",
    permissions: decoded.pages,
    scopes: decoded.scopes,
    createdAt: user.createdAt,
    lastLoginAt: user.sessions?.[0]?.createdAt ?? null
  };
}

router.get("/admins", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const clubId = getClubId(req);
  const users = await prisma.user.findMany({
    where: {
      role: "CLUB_ADMIN",
      ...(clubId ? { clubId } : {})
    },
    include: {
      sessions: {
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 1
      },
      adminPermission: true
    },
    orderBy: { createdAt: "desc" }
  });
  res.json(users.map(serializeAdminUser));
});

router.post("/admins", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const clubId = getClubId(req);
  if (!clubId) return res.status(400).json({ error: "Club context missing" });

  const fullName = String(req.body.fullName ?? "").trim();
  const email = String(req.body.email ?? "").trim().toLowerCase();
  const password = String(req.body.password ?? "");
  const phone = req.body.phone != null ? String(req.body.phone).trim() : "";
  const status = req.body.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";

  const pagesInput = Array.isArray(req.body.permissions) ? req.body.permissions : [];
  const scopesInput = Array.isArray(req.body.scopes) ? req.body.scopes : [];
  const roleLabel = String(req.body.roleLabel ?? req.body.role ?? "Admin").trim() || "Admin";
  const encoded = encodeAdminPermissions({ pages: pagesInput, roleLabel, scopes: scopesInput });

  if (!fullName) return res.status(400).json({ error: "fullName is required" });
  if (!email) return res.status(400).json({ error: "email is required" });
  if (password.length < 8) return res.status(400).json({ error: "password must be at least 8 characters" });
  if (!encoded.pages.length) return res.status(400).json({ error: "Select at least one page permission" });

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return res.status(409).json({ error: "Email already in use" });

  const passwordHash = await hashPassword(password);

  const admin = await prisma.user.create({
    data: {
      clubId,
      role: "CLUB_ADMIN",
      fullName,
      email,
      phone: phone || null,
      passwordHash,
      adminPermission: {
        create: {
          clubId,
          status,
          permissions: encoded
        }
      }
    },
    include: {
      adminPermission: true,
      sessions: {
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 1
      }
    }
  });

  await writeAuditLog({
    userId: req.user.id,
    action: "CREATE",
    entityType: "AdminUser",
    entityId: admin.id
  });
  res.status(201).json(serializeAdminUser(admin));
});

router.patch("/admins/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const existing = await prisma.user.findUnique({
    where: { id: req.params.id },
    include: { adminPermission: true }
  });
  if (!existing || existing.role !== "CLUB_ADMIN") {
    return res.status(404).json({ error: "Admin not found" });
  }

  const emailNext = req.body.email != null ? String(req.body.email).trim().toLowerCase() : existing.email;
  if (emailNext !== existing.email) {
    const taken = await prisma.user.findUnique({ where: { email: emailNext } });
    if (taken) return res.status(409).json({ error: "Email already in use" });
  }

  const password = req.body.password != null ? String(req.body.password) : "";
  if (password && password.length < 8) {
    return res.status(400).json({ error: "password must be at least 8 characters" });
  }

  const prevDecoded = existing.adminPermission
    ? decodeAdminPermissions(existing.adminPermission.permissions)
    : { pages: [], roleLabel: "Admin", scopes: [] };
  const pagesInput = Array.isArray(req.body.permissions) ? req.body.permissions : prevDecoded.pages;
  const scopesInput = Array.isArray(req.body.scopes) ? req.body.scopes : prevDecoded.scopes;
  const roleLabel =
    req.body.roleLabel != null
      ? String(req.body.roleLabel).trim() || prevDecoded.roleLabel
      : req.body.role != null
        ? String(req.body.role).trim() || prevDecoded.roleLabel
        : prevDecoded.roleLabel;
  const encoded = encodeAdminPermissions({ pages: pagesInput, roleLabel, scopes: scopesInput });

  if (!encoded.pages.length) {
    return res.status(400).json({ error: "Select at least one page permission" });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: existing.id },
      data: {
        fullName: req.body.fullName != null ? String(req.body.fullName).trim() : existing.fullName,
        email: emailNext,
        ...(req.body.phone !== undefined ? { phone: String(req.body.phone).trim() || null } : {}),
        ...(password ? { passwordHash: await hashPassword(password) } : {})
      }
    });
    await tx.adminPermission.upsert({
      where: { userId: existing.id },
      create: {
        userId: existing.id,
        clubId: existing.clubId ?? getClubId(req),
        status: req.body.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
        permissions: encoded
      },
      update: {
        status: req.body.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
        permissions: encoded
      }
    });
    return tx.user.findUnique({
      where: { id: existing.id },
      include: {
        adminPermission: true,
        sessions: {
          where: { status: "ACTIVE" },
          orderBy: { createdAt: "desc" },
          take: 1
        }
      }
    });
  });

  await writeAuditLog({
    userId: req.user.id,
    action: "UPDATE",
    entityType: "AdminUser",
    entityId: existing.id
  });
  res.json(serializeAdminUser(updated));
});

router.delete("/admins/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing || existing.role !== "CLUB_ADMIN") {
    return res.status(404).json({ error: "Admin not found" });
  }
  await prisma.user.update({
    where: { id: existing.id },
    data: {
      adminPermission: {
        upsert: {
          create: {
            clubId: existing.clubId ?? getClubId(req),
            status: "INACTIVE",
            permissions: encodeAdminPermissions({ pages: [], roleLabel: "Admin" })
          },
          update: {
            status: "INACTIVE"
          }
        }
      }
    }
  });
  await writeAuditLog({
    userId: req.user.id,
    action: "DEACTIVATE",
    entityType: "AdminUser",
    entityId: existing.id
  });
  res.status(204).send();
});

export default router;
