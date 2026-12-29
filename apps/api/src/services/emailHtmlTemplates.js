const BRAND = {
  clubName: process.env.CLUB_NAME ?? "Padel Tour Club",
  logoUrl: process.env.MAIL_LOGO_URL?.trim() || "https://padeltourclub.com/padel-logo-nobg.png",
  primary: "#f38e36",
  secondary: "#62af44",
  navy: "#131b2e",
  text: "#1a1718",
  textMuted: "#5f5758",
  surface: "#ffffff",
  surfaceLow: "#fff6ef",
  outline: "#e8d5c4",
  whatsapp: "+973 3999 4730",
  landline: "+973 1778 5898"
};

export const BOOKING_EMAIL_FOOTNOTE = {
  payOnArrival: "Please pay at the counter on arrival before your session starts.",
  onlinePending: "Complete your payment online to confirm this booking.",
  confirmed: null
};

const STATUS_TONE = {
  success: { accent: BRAND.secondary, pillBg: "#e8f5e9", pillText: "#2e7d32", label: "Confirmed" },
  warning: { accent: BRAND.primary, pillBg: "#fff3e0", pillText: "#e65100", label: "Action needed" },
  info: { accent: "#1976d2", pillBg: "#e3f2fd", pillText: "#1565c0", label: "Update" },
  neutral: { accent: BRAND.navy, pillBg: "#eceff1", pillText: BRAND.textMuted, label: null }
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function paragraph(text) {
  return `<p style="margin:0 0 12px;color:${BRAND.textMuted};font-size:15px;line-height:1.6;">${escapeHtml(text)}</p>`;
}

function unorderedList(items) {
  const lis = items
    .filter(Boolean)
    .map((item) => `<li style="margin:0 0 8px;color:${BRAND.textMuted};font-size:15px;line-height:1.5;">${escapeHtml(item)}</li>`)
    .join("");
  return `<ul style="margin:0 0 16px;padding:0 0 0 18px;">${lis}</ul>`;
}

function statusPill(tone) {
  const cfg = STATUS_TONE[tone] ?? STATUS_TONE.neutral;
  if (!cfg.label) return "";
  return `<span style="display:inline-block;margin-left:10px;padding:4px 10px;border-radius:999px;background:${cfg.pillBg};color:${cfg.pillText};font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;vertical-align:middle;">${escapeHtml(cfg.label)}</span>`;
}

function calloutBox({ tone = "warning", title, body }) {
  const cfg = STATUS_TONE[tone] ?? STATUS_TONE.warning;
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0 0;border-collapse:separate;border-radius:12px;border:1px solid ${cfg.accent}33;background:${cfg.pillBg};">
      <tr>
        <td style="padding:14px 16px;border-left:4px solid ${cfg.accent};">
          <div style="font-size:13px;font-weight:700;color:${cfg.pillText};margin-bottom:6px;">${escapeHtml(title)}</div>
          <div style="font-size:14px;line-height:1.55;color:${BRAND.text};">${escapeHtml(body)}</div>
        </td>
      </tr>
    </table>
  `;
}

function otpCodeBlock(code) {
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:12px 0 16px;">
      <tr>
        <td style="padding:16px 24px;border-radius:12px;border:2px dashed ${BRAND.outline};background:${BRAND.surfaceLow};text-align:center;">
          <div style="font-size:11px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px;">Your code</div>
          <div style="font-family:Consolas,Monaco,monospace;font-size:32px;font-weight:800;letter-spacing:.12em;color:${BRAND.navy};">${escapeHtml(code)}</div>
        </td>
      </tr>
    </table>
  `;
}

function summaryRow(title, value, isFirst = false) {
  const borderTop = isFirst ? `border-top:1px solid ${BRAND.outline};` : `border-top:none;`;
  return `
    <tr>
      <td style="padding:12px 16px;${borderTop}border-left:1px solid ${BRAND.outline};border-right:1px solid ${BRAND.outline};background:${BRAND.surface};">
        <div style="font-size:11px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:.05em;">${escapeHtml(title)}</div>
        <div style="margin-top:4px;font-size:15px;color:${BRAND.text};font-weight:600;">${escapeHtml(value)}</div>
      </td>
    </tr>
  `;
}

function bookingSummaryCard(booking) {
  const courtName = booking.court?.name ?? "Court";
  const slotLabel = booking.slotLabel ?? "N/A";
  const amount = Number(booking.totalAmount ?? 0);
  const currency = booking.currencyCode ?? "BHD";
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 4px;border-collapse:separate;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(19,27,46,0.06);" data-email-booking-summary="true">
      ${summaryRow("Court", courtName, true)}
      ${summaryRow("Time", slotLabel)}
      ${summaryRow("Booking ID", booking.id)}
      ${summaryRow("Total", `${amount} ${currency}`)}
      <tr>
        <td style="padding:0;border-left:1px solid ${BRAND.outline};border-right:1px solid ${BRAND.outline};border-bottom:1px solid ${BRAND.outline};border-radius:0 0 12px 12px;height:1px;line-height:1px;font-size:1px;">&nbsp;</td>
      </tr>
    </table>
  `;
}

function bookingSummary(booking) {
  const courtName = booking.court?.name ?? "Court";
  const slotLabel = booking.slotLabel ?? "";
  const amount = Number(booking.totalAmount ?? 0);
  const currency = booking.currencyCode ?? "BHD";
  return {
    lines: [`Court: ${courtName}`, `Time: ${slotLabel}`, `Booking ID: ${booking.id}`, `Total: ${amount} ${currency}`],
    table: bookingSummaryCard(booking)
  };
}

function renderPaymentFootnote(footnoteKey) {
  if (footnoteKey === "payOnArrival") {
    return calloutBox({
      tone: "warning",
      title: "Pay on arrival",
      body: BOOKING_EMAIL_FOOTNOTE.payOnArrival
    });
  }
  if (footnoteKey === "onlinePending") {
    return calloutBox({
      tone: "info",
      title: "Complete payment",
      body: BOOKING_EMAIL_FOOTNOTE.onlinePending
    });
  }
  return "";
}

function renderLayout({ preheader, heading, intro, bodyHtml, statusTone = "neutral" }) {
  const tone = STATUS_TONE[statusTone] ?? STATUS_TONE.neutral;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(heading)}</title>
  </head>
  <body style="margin:0;padding:0;background:${BRAND.surfaceLow};font-family:Inter,Arial,sans-serif;">
    <div style="display:none;overflow:hidden;line-height:1px;opacity:0;max-height:0;max-width:0;">${escapeHtml(preheader || intro || heading)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.surfaceLow};padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:${BRAND.surface};border:1px solid ${BRAND.outline};border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(19,27,46,0.08);">
            <tr>
              <td style="height:4px;line-height:4px;font-size:4px;background:linear-gradient(90deg,${BRAND.primary},${BRAND.secondary});">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:24px 28px 20px;background:linear-gradient(180deg,${BRAND.surfaceLow} 0%,${BRAND.surface} 100%);border-bottom:1px solid ${BRAND.outline};">
                <img src="${escapeHtml(BRAND.logoUrl)}" alt="${escapeHtml(BRAND.clubName)}" style="height:44px;display:block;margin-bottom:14px;" />
                <div style="font-size:24px;line-height:1.25;color:${BRAND.text};font-weight:800;">
                  ${escapeHtml(heading)}${statusPill(statusTone)}
                </div>
                <div style="margin-top:10px;font-size:15px;line-height:1.65;color:${BRAND.textMuted};">${escapeHtml(intro)}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 28px;background:${BRAND.surfaceLow};border-top:1px solid ${BRAND.outline};">
                <div style="font-size:14px;color:${BRAND.text};font-weight:700;margin-bottom:8px;">Need help?</div>
                <div style="font-size:13px;color:${BRAND.textMuted};line-height:1.6;">
                  WhatsApp: <a href="https://wa.me/97339994730" style="color:${BRAND.primary};text-decoration:none;font-weight:600;">${BRAND.whatsapp}</a><br/>
                  Landline: <a href="tel:+97317785898" style="color:${BRAND.primary};text-decoration:none;font-weight:600;">${BRAND.landline}</a>
                </div>
                <div style="margin-top:12px;font-size:12px;color:${BRAND.textMuted};">This email was sent by ${escapeHtml(BRAND.clubName)}.</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildRegistrationOtpTemplate({ fullName, code, clubName = BRAND.clubName }) {
  const subject = `${clubName} — verify your email`;
  const text = [
    `Hello ${fullName},`,
    "",
    `Your verification code is: ${code}`,
    "",
    "This code expires in 15 minutes.",
    "",
    "If you did not request this, you can ignore this email."
  ].join("\n");
  const html = renderLayout({
    preheader: `Your ${clubName} verification code`,
    heading: "Verify your email",
    intro: "Use the one-time code below to complete your registration.",
    statusTone: "info",
    bodyHtml: `
      ${paragraph(`Hello ${fullName},`)}
      ${otpCodeBlock(code)}
      ${paragraph("This code expires in 15 minutes. If you did not request this, you can safely ignore this email.")}
    `
  });
  return { subject, text, html };
}

export function buildEmailChangeOtpTemplate({ fullName, code, clubName = BRAND.clubName }) {
  const subject = `${clubName} — confirm your new email`;
  const text = [
    `Hello ${fullName},`,
    "",
    `Your email change verification code is: ${code}`,
    "",
    "This code expires in 15 minutes.",
    "",
    "If you did not request this, you can ignore this email."
  ].join("\n");
  const html = renderLayout({
    preheader: `Confirm your new ${clubName} email`,
    heading: "Confirm email change",
    intro: "Use the one-time code below to verify your new email address.",
    statusTone: "info",
    bodyHtml: `
      ${paragraph(`Hello ${fullName},`)}
      ${otpCodeBlock(code)}
      ${paragraph("This code expires in 15 minutes. If you did not request this, you can safely ignore this email.")}
    `
  });
  return { subject, text, html };
}

export function buildPasswordResetOtpTemplate({ code, clubName = BRAND.clubName }) {
  const subject = `${clubName} — password reset code`;
  const text = [
    "You requested a password reset.",
    "",
    `Your verification code is: ${code}`,
    "",
    "This code expires in 15 minutes.",
    "",
    "If you did not request this, you can ignore this email."
  ].join("\n");
  const html = renderLayout({
    preheader: `Your ${clubName} reset code`,
    heading: "Reset your password",
    intro: "Use the one-time code below to continue resetting your password.",
    statusTone: "info",
    bodyHtml: `
      ${paragraph("You requested a password reset.")}
      ${otpCodeBlock(code)}
      ${paragraph("This code expires in 15 minutes. If you did not request this, you can safely ignore this email.")}
    `
  });
  return { subject, text, html };
}

export function buildBookingConfirmedTemplate({
  booking,
  clubName = BRAND.clubName,
  footnoteKey = "confirmed"
}) {
  const summary = bookingSummary(booking);
  const subject = `${clubName} — booking confirmed`;
  const text = [
    "Your court booking is confirmed and payment has been received.",
    "",
    ...summary.lines,
    "",
    "We look forward to seeing you at the club."
  ].join("\n");
  const html = renderLayout({
    preheader: "Your booking is confirmed",
    heading: "Booking confirmed",
    intro: "Your payment was successful and your court is reserved.",
    statusTone: "success",
    bodyHtml: `
      ${summary.table}
      ${renderPaymentFootnote(footnoteKey)}
      ${paragraph("We look forward to seeing you at the club.")}
    `
  });
  return { subject, text, html };
}

export function buildBookingPaymentPendingTemplate({
  booking,
  clubName = BRAND.clubName,
  footnoteKey = "onlinePending"
}) {
  const summary = bookingSummary(booking);
  const footnote = BOOKING_EMAIL_FOOTNOTE.onlinePending;
  const subject = `${clubName} — complete your online payment`;
  const text = [
    "Your court is reserved. Please complete online payment to confirm your booking.",
    "",
    ...summary.lines,
    "",
    footnote
  ].join("\n");
  const html = renderLayout({
    preheader: "Complete your payment",
    heading: "Payment pending",
    intro: "Your court is reserved. Please complete online payment to confirm your booking.",
    statusTone: "warning",
    bodyHtml: `
      ${summary.table}
      ${renderPaymentFootnote(footnoteKey)}
    `
  });
  return { subject, text, html };
}

export function buildBookingReservedCashTemplate({
  booking,
  clubName = BRAND.clubName,
  footnoteKey = "payOnArrival"
}) {
  const summary = bookingSummary(booking);
  const footnote = BOOKING_EMAIL_FOOTNOTE.payOnArrival;
  const subject = `${clubName} — booking reserved (pay on arrival)`;
  const text = [
    "Your court is reserved. Payment is pending.",
    "",
    ...summary.lines,
    "",
    footnote
  ].join("\n");
  const html = renderLayout({
    preheader: "Your booking is reserved",
    heading: "Booking reserved",
    intro: "Your court is held for you. Payment is still pending.",
    statusTone: "warning",
    bodyHtml: `
      ${summary.table}
      ${renderPaymentFootnote(footnoteKey)}
    `
  });
  return { subject, text, html };
}

export function buildBookingCancelledTemplate({ booking, cancelReason, clubName = BRAND.clubName }) {
  const summary = bookingSummary(booking);
  const subject = `${clubName} — booking cancelled`;
  const text = [
    "Your booking has been cancelled by the club.",
    "",
    ...summary.lines,
    "",
    cancelReason ? `Reason: ${cancelReason}` : "",
    "",
    "Contact the club if you have questions about refunds."
  ].filter(Boolean).join("\n");
  const html = renderLayout({
    preheader: "Your booking was cancelled",
    heading: "Booking cancelled",
    intro: "Your booking has been cancelled by the club.",
    statusTone: "neutral",
    bodyHtml: `
      ${summary.table}
      ${cancelReason ? calloutBox({ tone: "neutral", title: "Cancellation reason", body: cancelReason }) : ""}
      ${paragraph("Contact the club if you have questions about refunds.")}
    `
  });
  return { subject, text, html };
}

export function buildAnnouncementTemplate({ subject, message }) {
  const text = message;
  const html = renderLayout({
    preheader: subject,
    heading: subject,
    intro: "Important update from Padel Tour Club.",
    statusTone: "info",
    bodyHtml: message
      .split(/\n+/)
      .map((line) => paragraph(line))
      .join("")
  });
  return { subject, text, html };
}

export function buildMembershipRenewalTemplate({ planName, expiresAt }) {
  const subject = "Membership renewal reminder";
  const isoValue = expiresAt instanceof Date ? expiresAt.toISOString() : String(expiresAt);
  const text = `Your ${planName} membership expires on ${isoValue}.`;
  const html = renderLayout({
    preheader: "Your membership is expiring soon",
    heading: "Membership renewal reminder",
    intro: "Your membership will expire soon. Renew now to keep booking without interruption.",
    statusTone: "warning",
    bodyHtml: unorderedList([
      `Plan: ${planName}`,
      `Expires on: ${isoValue}`
    ])
  });
  return { subject, text, html };
}

export function buildPartnerEnquiryNotificationTemplate({ enquiry }) {
  const subject = `New partner enquiry from ${enquiry.name}`;
  const text = [
    `Name: ${enquiry.name}`,
    enquiry.company ? `Company: ${enquiry.company}` : null,
    `Email: ${enquiry.email}`,
    enquiry.phone ? `Phone: ${enquiry.phone}` : null,
    "",
    enquiry.sponsorshipGoal
  ]
    .filter(Boolean)
    .join("\n");
  const html = renderLayout({
    preheader: subject,
    heading: "New partner enquiry",
    intro: "A new partner enquiry has been submitted through the website.",
    statusTone: "info",
    bodyHtml: `
      ${unorderedList([
        `Name: ${enquiry.name}`,
        enquiry.company ? `Company: ${enquiry.company}` : null,
        `Email: ${enquiry.email}`,
        enquiry.phone ? `Phone: ${enquiry.phone}` : null
      ])}
      ${paragraph("Sponsorship goal:")}
      ${paragraph(enquiry.sponsorshipGoal)}
    `
  });
  return { subject, text, html };
}
