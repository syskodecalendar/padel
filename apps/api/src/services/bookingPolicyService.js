import { prisma } from "../db.js";
import { HttpError } from "../errors/httpError.js";
import {
  isClubOnlineProviderEnabled,
  paymentOptionsFromSettings
} from "../payments/config/paymentOptions.js";

export async function getClubSettingsForCourt(court) {
  const clubId = court?.clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
  if (!clubId) return null;
  return prisma.clubSettings.findUnique({ where: { clubId } });
}

export function leadTimeMinutesFromPolicy(clubSettings, bookingRule) {
  if (clubSettings?.leadTimeMinutes != null) return clubSettings.leadTimeMinutes;
  if (bookingRule?.advanceBookingHours != null) return bookingRule.advanceBookingHours * 60;
  return 120;
}

export function cancellationCutoffMinutesFromPolicy(clubSettings, bookingRule) {
  if (clubSettings?.cancellationCutoffMinutes != null) return clubSettings.cancellationCutoffMinutes;
  if (bookingRule?.cancellationCutoffHours != null) return bookingRule.cancellationCutoffHours * 60;
  return 0;
}

export async function assertBookingsOpenForClub(clubId, { isAdmin }) {
  if (isAdmin) return;
  if (!clubId) return;
  const settings = await prisma.clubSettings.findUnique({ where: { clubId } });
  const open = settings?.metadata?.bookingsOpen === true;
  if (!open) {
    throw HttpError.forbidden("Bookings are not open yet", "BOOKINGS_CLOSED");
  }
}

async function loadPaymentOptionsForClub(clubId) {
  const resolvedClubId = clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
  if (!resolvedClubId) return paymentOptionsFromSettings(null);
  const settings = await prisma.clubSettings.findUnique({
    where: { clubId: resolvedClubId },
    select: {
      paymentCashOnArrivalEnabled: true,
      paymentBenefitGatewayEnabled: true,
      paymentBenefitPayEnabled: true,
      paymentEazyGatewayEnabled: true,
      paymentApplePayEnabled: true
    }
  });
  return paymentOptionsFromSettings(settings);
}

export async function getPaymentOptionsForClub(clubId) {
  return loadPaymentOptionsForClub(clubId);
}

export async function assertPaymentMethodAllowedForClub(clubId, paymentMethod, onlinePaymentProvider = null) {
  if (!paymentMethod) return;
  const options = await loadPaymentOptionsForClub(clubId);

  if (paymentMethod === "CASH_ON_ARRIVAL") {
    if (!options.CASH_ON_ARRIVAL) {
      throw HttpError.badRequest("Cash on arrival is not enabled", "PAYMENT_METHOD_DISABLED");
    }
    return;
  }

  if (paymentMethod === "ONLINE") {
    const provider = onlinePaymentProvider
      ? String(onlinePaymentProvider).toUpperCase()
      : null;
    if (provider) {
      if (!isClubOnlineProviderEnabled(options, provider)) {
        throw HttpError.badRequest("Online payment provider is not enabled", "PAYMENT_PROVIDER_DISABLED", {
          provider
        });
      }
      return;
    }
    const anyOnline = ["BENEFIT_GATEWAY", "BENEFIT_PAY", "EAZY_GATEWAY", "APPLE_PAY"]
      .some((id) => options[id] === true);
    if (!anyOnline) {
      throw HttpError.badRequest("No online payment methods are enabled", "PAYMENT_PROVIDER_DISABLED");
    }
  }
}

export async function assertBookingLeadTime({ court, bookingRule, startTime, isAdmin }) {
  if (isAdmin) return;
  const clubSettings = await getClubSettingsForCourt(court);
  const leadMinutes = leadTimeMinutesFromPolicy(clubSettings, bookingRule);
  const minStart = Date.now() + leadMinutes * 60_000;
  if (startTime.getTime() < minStart) {
    throw HttpError.badRequest("Booking violates lead-time policy", "LEAD_TIME_VIOLATION");
  }
}

export async function assertCancellationAllowed({
  booking,
  court,
  bookingRule,
  isAdmin,
  memberSelfCancel = false
}) {
  if (isAdmin) return;
  if (memberSelfCancel) return;
  const clubSettings = await getClubSettingsForCourt(court);
  const cutoffMinutes = cancellationCutoffMinutesFromPolicy(clubSettings, bookingRule);
  if (cutoffMinutes <= 0) return;
  if (booking.startTime.getTime() - Date.now() < cutoffMinutes * 60_000) {
    throw HttpError.badRequest("Cancellation cutoff window passed", "CANCELLATION_CUTOFF");
  }
}

export function initialBookingStatus() {
  return "CONFIRMED";
}

export function initialPaymentStatus(clubSettings) {
  return clubSettings?.autoConfirmBookings === false ? "FAILED" : "CONFIRMED";
}
