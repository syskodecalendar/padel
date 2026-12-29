import { intlLocale } from '../i18n/constants.js'

export function formatBhd(value, locale) {
  const amount = typeof value === 'number' ? value : Number(value)
  if (Number.isNaN(amount)) return 'BHD --'
  const tag = intlLocale(locale)
  try {
    return new Intl.NumberFormat(tag, {
      style: 'currency',
      currency: 'BHD',
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }).format(amount)
  } catch {
    return `BHD ${amount.toFixed(3)}`
  }
}
