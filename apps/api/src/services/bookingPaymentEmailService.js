import { prisma } from "../db.js";
import { sendBookingConfirmedEmail } from "./emailTemplates.js";

const bookingEmailInclude = {
  user: true,
  court: true,
  payment: true
};

export async function sendGuestEmailOnAdminPaymentConfirmation({
  bookingId,
  previousPaymentStatus
}) {
  if (previousPaymentStatus === "CONFIRMED") return;

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: bookingEmailInclude
  });
  if (!booking || booking.paymentStatus !== "CONFIRMED") return;

  const userEmail = booking.user?.email;
  if (!userEmail) return;

  await sendBookingConfirmedEmail({
    booking,
    userEmail,
    confirmationSource: "admin"
  });
}
