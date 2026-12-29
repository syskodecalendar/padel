import {
  getBenefitGatewayConfig,
  isBenefitGatewayEnabled,
  isBenefitGatewayMisconfigured,
  CURRENCY_NUMERIC
} from "./benefitGatewayConfig.js";
import { isBenefitPayEnabled, isBenefitPayMisconfigured } from "./benefitPayConfig.js";

/** @deprecated use isBenefitGatewayEnabled */
export function isBenefitEnabled() {
  return isBenefitGatewayEnabled();
}

/** @deprecated use gatewayRegistry helpers */
export function getPaymentProvider() {
  if (isBenefitGatewayMisconfigured() || isBenefitPayMisconfigured()) {
    return "benefit_misconfigured";
  }
  if (isBenefitGatewayEnabled()) return "benefit";
  return "mock";
}

/** @deprecated */
export function isBenefitMisconfigured() {
  return getPaymentProvider() === "benefit_misconfigured";
}

/** @deprecated use getBenefitGatewayConfig */
export function getBenefitConfig() {
  return getBenefitGatewayConfig();
}

export { CURRENCY_NUMERIC, isBenefitGatewayEnabled, isBenefitPayEnabled };
