import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAnnouncementTemplate,
  buildBookingCancelledTemplate,
  buildBookingConfirmedTemplate,
  buildBookingPaymentPendingTemplate,
  buildBookingReservedCashTemplate,
  buildMembershipRenewalTemplate,
  buildPartnerEnquiryNotificationTemplate,
  buildPasswordResetOtpTemplate,
  buildRegistrationOtpTemplate
} from "../src/services/emailHtmlTemplates.js";

test("registration OTP template includes code in html and text", () => {
  const payload = buildRegistrationOtpTemplate({
    fullName: "Sneha",
    code: "123456",
    clubName: "Padel Tour Club"
  });
  assert.equal(payload.subject, "Padel Tour Club — verify your email");
  assert.match(payload.text, /123456/);
  assert.match(payload.html, /123456/);
  assert.match(payload.html, /Verify your email/);
  assert.match(payload.html, /Your code/);
  assert.match(payload.html, /linear-gradient/);
});

test("password reset template includes reset content", () => {
  const payload = buildPasswordResetOtpTemplate({ code: "998877", clubName: "Padel Tour Club" });
  assert.equal(payload.subject, "Padel Tour Club — password reset code");
  assert.match(payload.text, /password reset/i);
  assert.match(payload.html, /Reset your password/);
  assert.match(payload.html, /998877/);
});

test("booking templates include booking summary details", () => {
  const booking = {
    id: "BKNG-010626-0001",
    slotLabel: "01 Jun 2026, 18:00 - 19:00",
    totalAmount: 18,
    currencyCode: "BHD",
    court: { name: "Court A" }
  };
  const confirmed = buildBookingConfirmedTemplate({ booking, clubName: "Padel Tour Club" });
  const reserved = buildBookingReservedCashTemplate({ booking, clubName: "Padel Tour Club" });
  const cancelled = buildBookingCancelledTemplate({ booking, cancelReason: "Weather", clubName: "Padel Tour Club" });

  assert.match(confirmed.html, /Booking confirmed/);
  assert.match(confirmed.html, /Court A/);
  assert.match(confirmed.html, /data-email-booking-summary="true"/);
  assert.match(confirmed.text, /BKNG-010626-0001/);
  assert.doesNotMatch(confirmed.html, /counter on arrival/i);
  assert.doesNotMatch(confirmed.html, /reception/i);

  assert.match(reserved.html, /Booking reserved/);
  assert.match(reserved.text, /counter on arrival/i);
  assert.match(reserved.html, /Pay on arrival/);
  assert.match(reserved.text, /Please pay at the counter on arrival/);

  assert.match(cancelled.html, /Weather/);
  assert.match(cancelled.text, /Reason: Weather/);
});

test("booking payment pending template uses online footnote only", () => {
  const booking = {
    id: "BKNG-010626-0002",
    slotLabel: "02 Jun 2026, 10:00 - 11:00",
    totalAmount: 20,
    currencyCode: "BHD",
    court: { name: "Court B" }
  };
  const pending = buildBookingPaymentPendingTemplate({ booking, clubName: "Padel Tour Club" });
  assert.match(pending.html, /Complete payment/);
  assert.match(pending.text, /Complete your payment online/i);
  assert.doesNotMatch(pending.html, /counter on arrival/i);
});

test("announcement template keeps subject and message", () => {
  const payload = buildAnnouncementTemplate({
    subject: "Club update",
    message: "Courts 1 and 2 are under maintenance.\nPlease use court 3."
  });
  assert.equal(payload.subject, "Club update");
  assert.match(payload.text, /maintenance/);
  assert.match(payload.html, /Club update/);
  assert.match(payload.html, /Please use court 3/);
});

test("membership reminder template includes plan and expiry", () => {
  const payload = buildMembershipRenewalTemplate({
    planName: "Gold Membership",
    expiresAt: new Date("2026-06-15T10:00:00.000Z")
  });
  assert.equal(payload.subject, "Membership renewal reminder");
  assert.match(payload.text, /Gold Membership/);
  assert.match(payload.html, /Gold Membership/);
  assert.match(payload.html, /2026-06-15T10:00:00.000Z/);
});

test("partner enquiry notification template includes enquiry details", () => {
  const payload = buildPartnerEnquiryNotificationTemplate({
    enquiry: {
      name: "Test Partner",
      company: "Test Co",
      email: "partner@example.com",
      phone: "+973 1234",
      sponsorshipGoal: "Branding and event activation"
    }
  });
  assert.equal(payload.subject, "New partner enquiry from Test Partner");
  assert.match(payload.text, /Test Co/);
  assert.match(payload.html, /Branding and event activation/);
  assert.match(payload.html, /New partner enquiry/);
});
