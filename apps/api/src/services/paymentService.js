import { resolvePaymentIntent } from "../payments/services/paymentOrchestrator.js";

export async function processPayment(input) {
  return resolvePaymentIntent(input);
}

export { getPaymentProvider, isBenefitEnabled, isBenefitMisconfigured } from "../payments/config/benefitConfig.js";
export { isBenefitGatewayEnabled } from "../payments/config/benefitGatewayConfig.js";
export { isBenefitPayEnabled } from "../payments/config/benefitPayConfig.js";
export { getAvailablePaymentProviders } from "../payments/services/paymentOrchestrator.js";
