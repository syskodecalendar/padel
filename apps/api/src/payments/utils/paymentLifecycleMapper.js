/**
 * Map gateway-specific outcomes to unified PaymentLifecycleStatus.
 * @param {string} provider - MOCK | BENEFIT_GATEWAY | BENEFIT_PAY
 * @param {string} providerStatus - raw gateway status/result
 * @param {{ verified?: boolean, completed?: boolean }} [opts]
 * @returns {string}
 */
export function mapProviderStatusToLifecycle(provider, providerStatus, opts = {}) {
  const status = String(providerStatus ?? "").toUpperCase();

  if (opts.completed) return "COMPLETED";
  if (opts.verified) return "VERIFIED";

  if (provider === "BENEFIT_GATEWAY") {
    if (status === "CAPTURED" || status === "SUCCESS") return "SUCCESS";
    if (status === "INITIATED" || status === "REDIRECTED") return status;
    if (status === "PENDING") return "PENDING";
    if (status === "CANCELED" || status === "CANCELLED" || status.includes("CANCEL")) return "FAILED";
    if (status === "FAILED" || status === "ERROR" || status === "NOT CAPTURED") return "FAILED";
  }

  if (provider === "BENEFIT_PAY") {
    if (status === "SUCCESS") return "SUCCESS";
    if (status === "PENDING" || status === "IN_PROGRESS") return "PENDING";
    if (status === "FAILED" || status === "FAILURE" || status === "CANCELLED") return "FAILED";
  }

  if (provider === "EAZY_GATEWAY" || provider === "APPLE_PAY") {
    if (status === "CAPTURED" || status === "PAID" || status === "SUCCESS") return "SUCCESS";
    if (status === "INITIATED" || status === "REDIRECTED") return status;
    if (status === "PENDING" || status === "AUTHORIZED") return "PENDING";
    if (status === "CANCELED" || status === "CANCELLED" || status.includes("CANCEL")) return "FAILED";
    if (status === "FAILED" || status === "ERROR" || status === "DECLINED") return "FAILED";
  }

  if (status === "FAILED" || status === "ERROR") return "FAILED";
  if (status === "PENDING") return "PENDING";
  return status || "PENDING";
}

export function isTerminalLifecycle(status) {
  return status === "COMPLETED" || status === "FAILED";
}

export function isSuccessLifecycle(status) {
  return status === "SUCCESS" || status === "VERIFIED" || status === "COMPLETED";
}
