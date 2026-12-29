import { prisma } from "../db.js";
import { formatSlotLabelFromBooking } from "../utils/clubTimeFormat.js";

function resolveCourtImageFileId(court) {
  const rules = court?.rules;
  if (!rules || typeof rules !== "object") return null;
  const images = rules.images;
  if (!Array.isArray(images) || images.length === 0) return null;
  const first = images[0];
  return typeof first === "string" && first.length > 0 ? first : null;
}

export function buildBookingNotificationMetadata({ booking, kind, cancelReason }) {
  const courtName = booking.court?.name ?? "Court";
  const bookerName = booking.user?.fullName ?? "Member";
  return {
    kind,
    bookingId: booking.id,
    courtName,
    courtImageFileId: resolveCourtImageFileId(booking.court),
    slotLabel: formatSlotLabelFromBooking(booking),
    bookerName,
    priceAmount: Number(booking.totalAmount ?? 0),
    currencyCode: booking.currencyCode ?? "BHD",
    ...(cancelReason ? { cancelReason } : {})
  };
}

function buildBookingNotificationCopy({ metadata, kind }) {
  const price = `${metadata.priceAmount} ${metadata.currencyCode}`;
  const lines = [
    `Court: ${metadata.courtName}`,
    `Slot: ${metadata.slotLabel}`,
    `Booker: ${metadata.bookerName}`,
    `Price: ${price}`
  ];
  if (metadata.cancelReason) {
    lines.push(`Reason: ${metadata.cancelReason}`);
  }
  const subject = kind === "BOOKING_CANCELLED" ? "Booking cancelled" : "New booking received";
  const message = lines.join("\n");
  return { subject, message };
}

async function findClubAdminRecipients(clubId) {
  if (clubId) {
    const scoped = await prisma.user.findMany({
      where: { role: "CLUB_ADMIN", clubId },
      select: { id: true }
    });
    if (scoped.length > 0) return scoped;
  }
  return prisma.user.findMany({
    where: { role: "CLUB_ADMIN" },
    select: { id: true }
  });
}

export async function notifyClubAdminsOfBookingEvent({ booking, kind, cancelReason }) {
  if (!booking?.id) return;

  const clubId = booking.clubId ?? booking.court?.clubId ?? null;
  const admins = await findClubAdminRecipients(clubId);
  if (admins.length === 0) return;

  const metadata = buildBookingNotificationMetadata({ booking, kind, cancelReason });
  const { subject, message } = buildBookingNotificationCopy({ metadata, kind });

  await prisma.notification.createMany({
    data: admins.map((admin) => ({
      userId: admin.id,
      clubId,
      channel: "BOOKING",
      subject,
      message,
      metadata,
      isRead: false
    }))
  });
}
