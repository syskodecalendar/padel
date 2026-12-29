import { isBenefitGatewayEnabled, isBenefitGatewayMisconfigured } from "../config/benefitGatewayConfig.js";
import { isBenefitPayEnabled, isBenefitPayMisconfigured } from "../config/benefitPayConfig.js";
import {
  isEazyApplePayEnabled,
  isEazyApplePayMisconfigured,
  isEazyGatewayEnabled,
  isEazyGatewayMisconfigured
} from "../config/eazyGatewayConfig.js";
import { isClubOnlineProviderEnabled, paymentOptionsFromSettings } from "../config/paymentOptions.js";
import { benefitGateway } from "./BenefitGateway.js";
import { benefitPayGateway } from "./BenefitPayGateway.js";
import { eazyGateway } from "./EazyGateway.js";
import { applePayGateway } from "./EazyApplePayGateway.js";
import { mockGateway } from "./MockGateway.js";
import { prisma } from "../../db.js";

const GATEWAYS = {
  MOCK: mockGateway,
  BENEFIT_GATEWAY: benefitGateway,
  BENEFIT_PAY: benefitPayGateway,
  EAZY_GATEWAY: eazyGateway,
  APPLE_PAY: applePayGateway
};

export function getGateway(provider) {
  const key = String(provider ?? "MOCK").toUpperCase();
  const gateway = GATEWAYS[key];
  if (!gateway) {
    throw new Error(`Unknown payment provider: ${provider}`);
  }
  return gateway;
}

/** Env-configured providers only (ignores club toggles). */
export function getEnvConfiguredProviders() {
  const providers = [];
  if (isBenefitGatewayEnabled()) {
    providers.push({
      id: "BENEFIT_GATEWAY",
      label: "Benefit (Debit Card)",
      mode: "redirect"
    });
  }
  if (isBenefitPayEnabled()) {
    providers.push({
      id: "BENEFIT_PAY",
      label: "BenefitPay",
      mode: "popup"
    });
  }
  if (isEazyGatewayEnabled()) {
    providers.push({
      id: "EAZY_GATEWAY",
      label: "Credit Card (Visa/Mastercard)",
      mode: "redirect"
    });
  } else if (process.env.EAZY_GATEWAY_ENABLED === "true") {
    providers.push({
      id: "EAZY_GATEWAY",
      label: "Credit Card (Visa/Mastercard)",
      mode: "redirect",
      configured: false
    });
  }
  if (isEazyApplePayEnabled()) {
    providers.push({
      id: "APPLE_PAY",
      label: "Apple Pay",
      mode: "redirect"
    });
  } else if (process.env.EAZY_APPLE_PAY_ENABLED === "true") {
    providers.push({
      id: "APPLE_PAY",
      label: "Apple Pay",
      mode: "redirect",
      configured: false
    });
  }
  return providers;
}

export function filterProvidersByClubOptions(providers, paymentOptions) {
  return providers.filter((p) => isClubOnlineProviderEnabled(paymentOptions, p.id));
}

export function getAvailableProviders(paymentOptions = null) {
  const envProviders = getEnvConfiguredProviders();
  if (!paymentOptions) return envProviders;
  return filterProvidersByClubOptions(envProviders, paymentOptions);
}

export async function loadClubPaymentOptions(clubId = null) {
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

export async function getAvailableProvidersForClub(clubId = null) {
  const options = await loadClubPaymentOptions(clubId);
  return getAvailableProviders(options);
}

function getConfiguredProviderIds(paymentOptions = null) {
  return getAvailableProviders(paymentOptions)
    .filter((p) => p.configured !== false)
    .map((p) => p.id);
}

export function resolveOnlineProvider(requestedProvider, paymentOptions = null) {
  const configuredIds = getConfiguredProviderIds(paymentOptions);
  const displayIds = getAvailableProviders(paymentOptions).map((p) => p.id);

  if (configuredIds.length === 0) {
    if (process.env.NODE_ENV === "production") {
      return { error: "NO_PROVIDERS", availableProviders: displayIds };
    }
    return { provider: "MOCK" };
  }

  if (configuredIds.length === 1) {
    if (requestedProvider && requestedProvider !== configuredIds[0]) {
      return { error: "PROVIDER_UNAVAILABLE", availableProviders: displayIds };
    }
    return { provider: configuredIds[0] };
  }

  if (!requestedProvider) {
    return { error: "PROVIDER_REQUIRED", availableProviders: displayIds };
  }

  if (!configuredIds.includes(requestedProvider)) {
    return { error: "PROVIDER_UNAVAILABLE", availableProviders: displayIds };
  }

  return { provider: requestedProvider };
}

export function hasMisconfiguredProvider() {
  return isBenefitGatewayMisconfigured()
    || isBenefitPayMisconfigured()
    || isEazyGatewayMisconfigured()
    || isEazyApplePayMisconfigured();
}
