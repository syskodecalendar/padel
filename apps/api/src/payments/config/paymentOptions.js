/** ClubSettings payment option column ↔ method/provider id */

export const PAYMENT_OPTION_COLUMNS = {
  CASH_ON_ARRIVAL: "paymentCashOnArrivalEnabled",
  BENEFIT_GATEWAY: "paymentBenefitGatewayEnabled",
  BENEFIT_PAY: "paymentBenefitPayEnabled",
  EAZY_GATEWAY: "paymentEazyGatewayEnabled",
  APPLE_PAY: "paymentApplePayEnabled"
};

export const ONLINE_PAYMENT_OPTION_IDS = [
  "BENEFIT_GATEWAY",
  "BENEFIT_PAY",
  "EAZY_GATEWAY",
  "APPLE_PAY"
];

export const ALL_PAYMENT_OPTION_IDS = ["CASH_ON_ARRIVAL", ...ONLINE_PAYMENT_OPTION_IDS];

const DEFAULT_TRUE = true;

export function paymentOptionsFromSettings(settings) {
  return {
    CASH_ON_ARRIVAL: settings?.paymentCashOnArrivalEnabled !== false,
    BENEFIT_GATEWAY: settings?.paymentBenefitGatewayEnabled !== false,
    BENEFIT_PAY: settings?.paymentBenefitPayEnabled !== false,
    EAZY_GATEWAY: settings?.paymentEazyGatewayEnabled !== false,
    APPLE_PAY: settings?.paymentApplePayEnabled !== false
  };
}

export function defaultPaymentOptions() {
  return paymentOptionsFromSettings(null);
}

export function resolvePaymentOptionFlags(body, before) {
  const cash = Boolean(
    body.paymentCashOnArrivalEnabled
      ?? before?.paymentCashOnArrivalEnabled
      ?? DEFAULT_TRUE
  );
  const benefitGateway = Boolean(
    body.paymentBenefitGatewayEnabled
      ?? before?.paymentBenefitGatewayEnabled
      ?? DEFAULT_TRUE
  );
  const benefitPay = Boolean(
    body.paymentBenefitPayEnabled
      ?? before?.paymentBenefitPayEnabled
      ?? DEFAULT_TRUE
  );
  const eazy = Boolean(
    body.paymentEazyGatewayEnabled
      ?? before?.paymentEazyGatewayEnabled
      ?? DEFAULT_TRUE
  );
  const apple = Boolean(
    body.paymentApplePayEnabled
      ?? before?.paymentApplePayEnabled
      ?? DEFAULT_TRUE
  );
  return {
    paymentCashOnArrivalEnabled: cash,
    paymentBenefitGatewayEnabled: benefitGateway,
    paymentBenefitPayEnabled: benefitPay,
    paymentEazyGatewayEnabled: eazy,
    paymentApplePayEnabled: apple
  };
}

export function hasAnyPaymentOptionEnabled(flags) {
  return Boolean(
    flags.paymentCashOnArrivalEnabled
      || flags.paymentBenefitGatewayEnabled
      || flags.paymentBenefitPayEnabled
      || flags.paymentEazyGatewayEnabled
      || flags.paymentApplePayEnabled
  );
}

export function isClubOnlineProviderEnabled(options, providerId) {
  const key = String(providerId ?? "").toUpperCase();
  if (!ONLINE_PAYMENT_OPTION_IDS.includes(key)) return false;
  return options?.[key] === true;
}
