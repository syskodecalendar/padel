import { createRouter } from "../createRouter.js";
import { partnerEnquiryCreateSchema, partnerEnquiryPatchSchema } from "@padel/shared-types";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { writeAuditLog } from "../services/auditService.js";
import { sendEmail } from "../services/emailService.js";
import { buildPartnerEnquiryNotificationTemplate } from "../services/emailHtmlTemplates.js";
import { parseOrThrow } from "../utils/parseRequest.js";
import { runSideEffect } from "../utils/sideEffects.js";
import { verifyRecaptchaToken } from "../services/recaptchaService.js";

const router = createRouter();

const enquiryInclude = {
  updates: {
    orderBy: { createdAt: "desc" },
    take: 20
  }
};

function getDefaultClubId() {
  const value = process.env.DEFAULT_CLUB_ID?.trim();
  return value || null;
}

function getScopedClubIds(req) {
  return [...new Set([req.user?.clubId ?? null, getDefaultClubId()].filter(Boolean))];
}

function buildPartnerEnquiryClubFilter(req) {
  const scopeIds = getScopedClubIds(req);
  if (scopeIds.length === 0) return {};
  const clubMatch =
    scopeIds.length === 1
      ? { clubId: scopeIds[0] }
      : { clubId: { in: scopeIds } };
  return {
    OR: [clubMatch, { clubId: null }]
  };
}

function assertClubAccessToEnquiry(req, enquiry) {
  if (!enquiry.clubId) return true;
  const scopeIds = getScopedClubIds(req);
  if (scopeIds.length === 0) return true;
  return scopeIds.includes(enquiry.clubId);
}

async function resolveEnquiryClubId(bodyClubId) {
  if (bodyClubId) return bodyClubId;
  const defaultClubId = getDefaultClubId();
  if (defaultClubId) return defaultClubId;
  const club = await prisma.club.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true }
  });
  return club?.id ?? null;
}

function normalizeAdminNotes(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function notifyClubOfNewEnquiry(enquiry) {
  if (!enquiry.clubId) return;
  const settings = await prisma.clubSettings.findUnique({ where: { clubId: enquiry.clubId } });
  const to = settings?.metadata?.email;
  if (!to || typeof to !== "string" || !to.includes("@")) return;
  const payload = buildPartnerEnquiryNotificationTemplate({ enquiry });
  await sendEmail({ to, ...payload }).catch(() => undefined);
}

router.post("/", async (req, res) => {
  const parsed = parseOrThrow(partnerEnquiryCreateSchema, req.body ?? {});
  const { captchaToken, name, company, email, phone, sponsorshipGoal, clubId: bodyClubId } = parsed;

  const captchaResult = await verifyRecaptchaToken(captchaToken);
  if (!captchaResult.ok) {
    return res.status(captchaResult.status).json({ error: captchaResult.error });
  }

  const clubId = await resolveEnquiryClubId(bodyClubId);

  const enquiry = await prisma.partnerEnquiry.create({
    data: {
      clubId,
      name,
      company: company ?? null,
      email,
      phone: phone ?? null,
      sponsorshipGoal,
      status: "NEW"
    },
    include: enquiryInclude
  });

  res.status(201).json(enquiry);
  runSideEffect("partner-enquiry-notify", () => notifyClubOfNewEnquiry(enquiry));
});

router.get("/", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const enquiries = await prisma.partnerEnquiry.findMany({
    where: {
      ...buildPartnerEnquiryClubFilter(req),
      ...(req.query.status ? { status: req.query.status } : {})
    },
    include: {
      updates: {
        orderBy: { createdAt: "desc" },
        take: 5
      }
    },
    orderBy: { submittedAt: "desc" }
  });
  res.json(enquiries);
});

router.patch("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const parsed = partnerEnquiryPatchSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const existing = await prisma.partnerEnquiry.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: "Enquiry not found" });
  if (!assertClubAccessToEnquiry(req, existing)) {
    return res.status(403).json({ error: "Forbidden" });
  }

  const nextStatus = parsed.data.status ?? existing.status;
  const notesProvided = Object.prototype.hasOwnProperty.call(req.body ?? {}, "adminNotes");
  const nextAdminNotes = notesProvided
    ? normalizeAdminNotes(parsed.data.adminNotes)
    : existing.adminNotes;

  const statusChanged = nextStatus !== existing.status;
  const notesChanged = notesProvided && nextAdminNotes !== existing.adminNotes;

  if (!statusChanged && !notesChanged) {
    const unchanged = await prisma.partnerEnquiry.findUnique({
      where: { id: existing.id },
      include: enquiryInclude
    });
    return res.json(unchanged);
  }

  const updated = await prisma.partnerEnquiry.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      adminNotes: nextAdminNotes
    },
    include: enquiryInclude
  });

  if (statusChanged || notesChanged) {
    await prisma.partnerEnquiryUpdate.create({
      data: {
        enquiryId: existing.id,
        actorUserId: req.user.id,
        fromStatus: existing.status,
        toStatus: nextStatus,
        notes: notesProvided ? nextAdminNotes : null
      }
    });
  }

  await writeAuditLog({
    userId: req.user.id,
    action: "UPDATE",
    entityType: "PartnerEnquiry",
    entityId: existing.id
  });

  const withUpdates = await prisma.partnerEnquiry.findUnique({
    where: { id: existing.id },
    include: enquiryInclude
  });

  res.json(withUpdates ?? updated);
});

router.post("/:id/triage", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const existing = await prisma.partnerEnquiry.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: "Enquiry not found" });
  if (!assertClubAccessToEnquiry(req, existing)) {
    return res.status(403).json({ error: "Forbidden" });
  }
  const status = req.body.status ?? existing.status;
  const notes = req.body.notes ?? null;
  const updated = await prisma.partnerEnquiry.update({
    where: { id: existing.id },
    data: {
      status,
      adminNotes: notes ?? existing.adminNotes
    }
  });
  await prisma.partnerEnquiryUpdate.create({
    data: {
      enquiryId: existing.id,
      actorUserId: req.user.id,
      fromStatus: existing.status,
      toStatus: status,
      notes
    }
  });
  res.json(updated);
});

router.get("/:id", requireAuth, async (req, res) => {
  const enquiry = await prisma.partnerEnquiry.findUnique({
    where: { id: req.params.id },
    include: { updates: { orderBy: { createdAt: "desc" } } }
  });
  if (!enquiry) return res.status(404).json({ error: "Enquiry not found" });
  if (req.user.role === "CLUB_ADMIN") {
    if (!assertClubAccessToEnquiry(req, enquiry)) {
      return res.status(403).json({ error: "Forbidden" });
    }
  } else if (req.user.email !== enquiry.email) {
    return res.status(403).json({ error: "Forbidden" });
  }
  res.json(enquiry);
});

export default router;
