import { extractBenefitCallbackTrackId } from "../gateways/BenefitGateway.js";
import { findPaymentByTrackId } from "../repositories/paymentRepository.js";
import { isSuccessLifecycle } from "../utils/paymentLifecycleMapper.js";

/**
 * When callback processing throws, still try to redirect with a usable trackId.
 * If the payment is already CONFIRMED, treat as success (avoids empty trackId + failed URL).
 *
 * @param {Record<string, unknown>} body
 * @returns {Promise<{ trackId: string, outcome: string, payment: object | null }>}
 */
export async function resolveFailedCallbackRedirect(body) {
  const trackId = extractBenefitCallbackTrackId(body ?? {});
  let payment = null;
  if (trackId) {
    try {
      payment = await findPaymentByTrackId(trackId);
    } catch {
      payment = null;
    }
  }
  const alreadyConfirmed = payment
    && (payment.status === "CONFIRMED" || isSuccessLifecycle(payment.lifecycleStatus));
  return {
    trackId: payment?.trackId ?? trackId ?? "",
    outcome: alreadyConfirmed ? "success" : "failed",
    payment
  };
}
