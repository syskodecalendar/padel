import { prisma } from "../db.js";
import { serializePaymentForAdmin } from "./paymentDisplayService.js";
import { listEquipmentRows } from "./equipmentService.js";

const LIST_CAP = 5000;

const bookingInclude = {
  court: true,
  user: true,
  payment: true,
  addonItems: true
};

function parseIncludeFlags(includeParam) {
  const raw = String(includeParam ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return {
    slots: raw.includes("slots") || raw.includes("slot-templates") || raw.includes("templates")
  };
}

function courtInclude(flags) {
  if (!flags.slots) return undefined;
  return {
    slotTemplates: { where: { isActive: true } },
    slots: true,
    rateBands: { where: { isActive: true }, include: { tiers: true } }
  };
}

/**
 * Batched admin bootstrap — parallel Prisma queries, no per-court N+1.
 */
export async function loadAdminBootstrap({ user, includeParam }) {
  const clubId = user?.clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
  const flags = parseIncludeFlags(includeParam);
  const courtWhere = clubId ? { clubId } : {};
  const clubScoped = clubId ? { clubId } : {};

  const [
    courts,
    bookings,
    payments,
    members,
    coaches,
    equipment,
    notifications,
    settings,
    offers,
    partnerEnquiries
  ] = await Promise.all([
    prisma.court.findMany({
      where: courtWhere,
      orderBy: { name: "asc" },
      include: courtInclude(flags)
    }),
    prisma.booking.findMany({
      where: clubScoped,
      include: bookingInclude,
      orderBy: { startTime: "desc" },
      take: LIST_CAP
    }),
    prisma.payment.findMany({
      where: clubScoped,
      include: { user: true, booking: { include: { user: true } } },
      orderBy: { createdAt: "desc" },
      take: LIST_CAP
    }),
    prisma.user.findMany({
      where: clubId ? { clubId } : {},
      include: {
        memberProfile: true,
        guestProfile: true,
        memberships: { include: { plan: true } }
      },
      orderBy: { createdAt: "desc" },
      take: LIST_CAP
    }),
    prisma.coach.findMany({
      include: { availability: true },
      orderBy: { fullName: "asc" }
    }),
    listEquipmentRows({ clubId: clubId ?? undefined }),
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 200
    }),
    clubId
      ? prisma.clubSettings.findUnique({ where: { clubId } })
      : prisma.clubSettings.findFirst(),
    prisma.offer.findMany({
      where: clubScoped,
      include: { timeWindows: true, courts: true },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }]
    }),
    prisma.partnerEnquiry.findMany({
      where: clubScoped,
      orderBy: { submittedAt: "desc" },
      take: LIST_CAP
    })
  ]);

  return {
    courts,
    bookings,
    payments: payments.map(serializePaymentForAdmin),
    members,
    coaches,
    equipment,
    notifications,
    settings,
    offers,
    partnerEnquiries,
    fetchedAt: new Date().toISOString()
  };
}
