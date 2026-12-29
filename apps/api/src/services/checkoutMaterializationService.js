import { prisma } from "../db.js";
import { HttpError } from "../errors/httpError.js";
import { allocateBookingId } from "./bookingReferenceService.js";
import { ensureNoOverlap } from "./bookingService.js";
import { assertBookingSlotAllowed } from "./slotAvailabilityService.js";
import { persistBookingAddons } from "./bookingPricingService.js";

/**
 * Create a booking from a payment checkout draft (pay-first online flow).
 * Links payment → booking only; leave payment/booking paymentStatus PENDING until
 * finalizePaymentSuccess completes (paidAt, invoice, email). Marking CONFIRMED here
 * caused success redirects after inquiry failure without finishing finalize.
 */
export async function materializeBookingFromPayment(tx, payment, actorUserId) {
  const draft = payment.gatewayMetadata?.checkoutDraft;
  if (!draft) {
    throw HttpError.badRequest("Checkout draft missing on payment", "CHECKOUT_DRAFT_MISSING");
  }

  const startTime = new Date(draft.startTime);
  const endTime = new Date(draft.endTime);
  const durationMinutes = Number(draft.durationMinutes);

  await ensureNoOverlap({ courtId: draft.courtId, startTime, endTime });
  await assertBookingSlotAllowed({ courtId: draft.courtId, startTime, endTime });

  const privacyCurtainsRequested = Boolean(draft.privacyCurtainsRequested);
  if (privacyCurtainsRequested) {
    const draftCourt = await tx.court.findUnique({
      where: { id: draft.courtId },
      select: { privacyCurtainsAvailable: true }
    });
    if (!draftCourt?.privacyCurtainsAvailable) {
      throw HttpError.badRequest(
        "Privacy curtains are not available for this court",
        "PRIVACY_CURTAINS_UNAVAILABLE"
      );
    }
  }

  const bookingId = await allocateBookingId(tx);
  const totalMinor = BigInt(draft.totalMinor ?? "0");
  const subtotalMinor = BigInt(draft.subtotalMinor ?? draft.totalMinor ?? "0");
  const discountMinor = BigInt(draft.discountMinor ?? "0");

  const booking = await tx.booking.create({
    data: {
      id: bookingId,
      clubId: draft.clubId,
      courtId: draft.courtId,
      userId: draft.userId,
      startTime,
      endTime,
      bookingDate: new Date(Date.UTC(startTime.getUTCFullYear(), startTime.getUTCMonth(), startTime.getUTCDate())),
      durationMinutes,
      totalAmount: Number(draft.totalAmount),
      subtotalMinor,
      discountMinor,
      totalMinor,
      currencyCode: draft.currencyCode ?? "BHD",
      paymentStatus: "PENDING",
      offerId: draft.offerId ?? null,
      customerSource: draft.customerSource ?? null,
      createdByUserId: draft.createdByUserId ?? null,
      notes: draft.notes ?? null,
      privacyCurtainsRequested
    }
  });

  await persistBookingAddons(tx, booking.id, draft.addonItems ?? [], durationMinutes, {
    startTime,
    endTime
  });

  await tx.bookingStatusEvent.create({
    data: {
      bookingId: booking.id,
      status: booking.status,
      reason: "Created after payment confirmation",
      actorUserId: actorUserId ?? null
    }
  });

  await tx.payment.update({
    where: { id: payment.id },
    data: {
      bookingId: booking.id,
      userId: payment.userId ?? draft.userId,
      merchantOrderId: booking.id
    }
  });

  return booking;
}

export function buildCheckoutDraft({
  court,
  user,
  input,
  quote,
  totalAmount,
  startTime,
  endTime,
  reqUser
}) {
  return {
    clubId: court.clubId,
    courtId: input.courtId,
    userId: user.id,
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    durationMinutes: input.durationMinutes,
    totalAmount,
    subtotalMinor: String(quote?.subtotalMinor ?? BigInt(Math.round(totalAmount * 100))),
    discountMinor: String(quote?.discountMinor ?? 0n),
    totalMinor: String(quote?.totalMinor ?? BigInt(Math.round(totalAmount * 100))),
    currencyCode: quote?.currencyCode ?? court.currencyCode ?? "BHD",
    offerId: input.offerId ?? quote?.appliedOffer?.id ?? null,
    customerSource: input.customerSource ?? null,
    notes: input.notes ?? null,
    addonItems: input.addonItems ?? [],
    privacyCurtainsRequested: Boolean(input.privacyCurtainsRequested),
    createdByUserId: reqUser?.role === "CLUB_ADMIN" ? reqUser.id : null
  };
}
