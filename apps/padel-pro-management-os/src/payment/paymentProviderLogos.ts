export const PAYMENT_PROVIDER_LOGOS: Record<string, { src: string; alt: string; imgClassName?: string }> = {
  BENEFIT_GATEWAY: {
    src: '/Benefitpay%20gateway%20no%20bg.png',
    alt: 'BENEFIT Payment Gateway',
  },
  BENEFIT_PAY: {
    src: '/benifitpay%20no%20bg.png',
    alt: 'BenefitPay',
  },
  EAZY_GATEWAY: {
    src: '/eazy-credit-cards.svg',
    alt: 'Credit Card (Visa/Mastercard)',
    imgClassName: 'h-5 w-auto',
  },
  APPLE_PAY: {
    src: '/apple-pay.svg',
    alt: 'Apple Pay',
    imgClassName: 'h-5 w-auto',
  },
}

export function getPaymentProviderLogo(providerId: string) {
  return PAYMENT_PROVIDER_LOGOS[providerId] ?? null
}
