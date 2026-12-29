export function resolvePaymentCustomerName(payment) {
  if (!payment) return "";
  return payment.user?.fullName
    ?? payment.booking?.user?.fullName
    ?? "";
}

export function serializePaymentForAdmin(payment) {
  if (!payment) return payment;
  return {
    ...payment,
    amountMinor: payment.amountMinor != null ? String(payment.amountMinor) : "0",
    customerName: resolvePaymentCustomerName(payment)
  };
}
