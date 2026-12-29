import { formatSlotLabelFromBooking } from "../utils/clubTimeFormat.js";
import { sendTransactionalEmail } from "./mailgunService.js";
import {
  buildBookingCancelledTemplate,
  buildBookingConfirmedTemplate,
  buildBookingPaymentPendingTemplate,
  buildBookingReservedCashTemplate,
  buildPasswordResetOtpTemplate,
  buildRegistrationOtpTemplate,
  buildEmailChangeOtpTemplate
} from "./emailHtmlTemplates.js";

const CLUB_NAME = process.env.CLUB_NAME ?? "Padel Tour Club";

function withSlotLabel(booking) {
  return {
    ...booking,
    slotLabel: formatSlotLabelFromBooking(booking)
  };
}

export async function sendRegistrationOtpEmail({ to, code, fullName }) {
  const { subject, text, html } = buildRegistrationOtpTemplate({ to, code, fullName, clubName: CLUB_NAME });
  return sendTransactionalEmail({ to, subject, text, html });
}

export async function sendPasswordResetOtpEmail({ to, code }) {
  const { subject, text, html } = buildPasswordResetOtpTemplate({ to, code, clubName: CLUB_NAME });
  return sendTransactionalEmail({ to, subject, text, html });
}

export async function sendEmailChangeOtpEmail({ to, code, fullName }) {
  const { subject, text, html } = buildEmailChangeOtpTemplate({ fullName, code, clubName: CLUB_NAME });
  return sendTransactionalEmail({ to, subject, text, html });
}

export async function sendBookingConfirmedEmail({ booking, userEmail, confirmationSource = "online" }) {
  const payload = withSlotLabel(booking);
  const { subject, text, html } = buildBookingConfirmedTemplate({
    booking: payload,
    clubName: CLUB_NAME,
    footnoteKey: "confirmed"
  });
  return sendTransactionalEmail({ to: userEmail, subject, text, html });
}

export async function sendBookingPaymentPendingEmail({ booking, userEmail }) {
  const payload = withSlotLabel(booking);
  const { subject, text, html } = buildBookingPaymentPendingTemplate({
    booking: payload,
    clubName: CLUB_NAME,
    footnoteKey: "onlinePending"
  });
  return sendTransactionalEmail({ to: userEmail, subject, text, html });
}

export async function sendBookingReservedCashEmail({ booking, userEmail }) {
  const payload = withSlotLabel(booking);
  const { subject, text, html } = buildBookingReservedCashTemplate({
    booking: payload,
    clubName: CLUB_NAME,
    footnoteKey: "payOnArrival"
  });
  return sendTransactionalEmail({ to: userEmail, subject, text, html });
}

export async function sendBookingCancelledEmail({ booking, userEmail, cancelReason }) {
  const payload = withSlotLabel(booking);
  const { subject, text, html } = buildBookingCancelledTemplate({
    booking: payload,
    cancelReason,
    clubName: CLUB_NAME
  });
  return sendTransactionalEmail({ to: userEmail, subject, text, html });
}
