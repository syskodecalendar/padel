import { IPaymentGateway } from "../interfaces/IPaymentGateway.js";
import { generateTrackId } from "../repositories/paymentRepository.js";

export class MockGateway extends IPaymentGateway {
  get provider() {
    return "MOCK";
  }

  /** @deprecated */
  get name() {
    return "mock";
  }

  async createPayment(_input) {
    return { provider: this.provider };
  }

  createPaymentIntent({ amount, currency, bookingId, paymentMethod }) {
    if (paymentMethod === "CASH_ON_ARRIVAL") {
      return {
        provider: "MOCK",
        status: "PENDING",
        method: "CASH_ON_ARRIVAL",
        providerRef: `cash_${bookingId ?? Date.now()}`,
        amount,
        currency,
        requiresRedirect: false,
        requiresCheckout: false
      };
    }
    return {
      provider: "MOCK",
      status: "CONFIRMED",
      method: "ONLINE",
      providerRef: `mock_${bookingId ?? Date.now()}`,
      amount,
      currency,
      requiresRedirect: false,
      requiresCheckout: false
    };
  }

  async init() {
    throw new Error("Mock gateway does not require checkout init");
  }

  async verify() {
    return {
      success: true,
      internalStatus: "SUCCESS",
      providerStatus: "MOCK",
      gatewayMetadata: {}
    };
  }
}

export const mockGateway = new MockGateway();

export function buildMockOnlineIntent(input) {
  const trackId = generateTrackId(input.bookingId ?? "pending");
  return {
    provider: "MOCK",
    status: "CONFIRMED",
    method: "ONLINE",
    providerRef: trackId,
    amount: input.amount,
    currency: input.currency,
    requiresRedirect: false,
    requiresCheckout: false
  };
}

export function buildGatewayIntent(input, provider) {
  const trackId = generateTrackId(input.bookingId ?? "pending");
  const method = provider === "BENEFIT_PAY"
    ? "BENEFIT_PAY"
    : provider === "EAZY_GATEWAY"
      ? "CARD"
      : provider === "APPLE_PAY"
        ? "APPLE_PAY"
        : "BENEFIT_GATEWAY";
  return {
    provider,
    status: "PENDING",
    method,
    providerRef: provider === "BENEFIT_PAY" ? input.bookingId : trackId,
    trackId: usesTrackIdProvider(provider) ? trackId : null,
    referenceNumber: provider === "BENEFIT_PAY" ? null : null,
    amount: input.amount,
    currency: input.currency,
    lifecycleStatus: "CREATED",
    merchantOrderId: input.bookingId ?? null,
    requiresRedirect: usesTrackIdProvider(provider),
    requiresCheckout: true
  };
}

function usesTrackIdProvider(provider) {
  return provider === "BENEFIT_GATEWAY" || provider === "EAZY_GATEWAY" || provider === "APPLE_PAY";
}
