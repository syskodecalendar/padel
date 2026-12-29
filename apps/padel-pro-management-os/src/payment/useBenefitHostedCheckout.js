export {
  DEFAULT_GATEWAY_POLL,
  persistCheckoutSession,
  readCheckoutSession,
  clearCheckoutSession,
  redirectToHostedPayment,
  fetchPaymentStatus,
  pollPaymentStatus,
  waitForGatewayCheckout,
  isHostedRedirectProvider
} from './useHostedGatewayCheckout'

import { redirectToHostedPayment } from './useHostedGatewayCheckout'

/** @deprecated use redirectToHostedPayment('BENEFIT_GATEWAY', ...) */
export async function redirectToBenefitPayment(checkoutRef, idempotencyKey) {
  return redirectToHostedPayment('BENEFIT_GATEWAY', checkoutRef, idempotencyKey)
}
