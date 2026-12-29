import { createRouter } from "../createRouter.js";
import { prisma } from "../db.js";
import { requireRole } from "../middleware/auth.js";
import { sendEmail } from "../services/emailService.js";
import {
  buildAnnouncementTemplate,
  buildMembershipRenewalTemplate
} from "../services/emailHtmlTemplates.js";
import { HttpError } from "../errors/httpError.js";
import { runSideEffect } from "../utils/sideEffects.js";

const router = createRouter();

router.get("/", requireRole(["CLUB_ADMIN", "MEMBER", "GUEST"]), async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: "desc" }
  });
  res.json(notifications);
});

router.patch("/:id/read", requireRole(["CLUB_ADMIN", "MEMBER", "GUEST"]), async (req, res) => {
  const existing = await prisma.notification.findUnique({ where: { id: req.params.id } });
  if (!existing) throw HttpError.notFound("Notification not found", "NOTIFICATION_NOT_FOUND");
  if (req.user.role !== "CLUB_ADMIN" && existing.userId !== req.user.id) {
    throw HttpError.forbidden("Forbidden", "FORBIDDEN");
  }
  const notification = await prisma.notification.update({
    where: { id: existing.id },
    data: { isRead: true }
  });
  const unreadCount = await prisma.notification.count({
    where: { userId: req.user.id, isRead: false }
  });
  res.json({ notification, unreadCount });
});

router.patch("/read-all", requireRole(["CLUB_ADMIN", "MEMBER", "GUEST"]), async (req, res) => {
  const result = await prisma.notification.updateMany({
    where: { userId: req.user.id, isRead: false },
    data: { isRead: true }
  });
  res.json({ updated: result.count, unreadCount: 0 });
});

router.post("/announce", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const { subject, message } = req.body;
  const recipients = await prisma.user.findMany({
    where: { role: { in: ["MEMBER", "GUEST"] } },
    select: { id: true, email: true }
  });

  res.json({ sent: recipients.length });

  runSideEffect("announce-emails", async () => {
    const payload = buildAnnouncementTemplate({ subject, message });
    await Promise.all(
      recipients.map(async (user) => {
        await sendEmail({ to: user.email, ...payload });
        await prisma.notification.create({
          data: { userId: user.id, channel: "email", subject, message, sentAt: new Date() }
        });
      })
    );
  });
});

router.post("/membership-renewal-reminders", requireRole(["CLUB_ADMIN"]), async (_req, res) => {
  const upcoming = await prisma.membership.findMany({
    where: {
      expiresAt: {
        gte: new Date(),
        lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      }
    },
    include: { user: true, plan: true }
  });

  res.json({ sent: upcoming.length });

  runSideEffect("membership-renewal-emails", async () => {
    await Promise.all(
      upcoming.map(async (membership) => {
        const payload = buildMembershipRenewalTemplate({
          planName: membership.plan.name,
          expiresAt: membership.expiresAt
        });
        await sendEmail({
          to: membership.user.email,
          ...payload
        });
        await prisma.notification.create({
          data: {
            userId: membership.userId,
            channel: "email",
            subject: payload.subject,
            message: `Membership expires on ${membership.expiresAt.toISOString()}`,
            sentAt: new Date()
          }
        });
      })
    );
  });
});

export default router;
