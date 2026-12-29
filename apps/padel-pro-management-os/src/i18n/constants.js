export const LOCALE_STORAGE_KEY = 'padel.locale'
export const SUPPORTED_LOCALES = ['en', 'ar']
export const DEFAULT_LOCALE = 'en'

export function isRtlLocale(locale) {
  return locale === 'ar'
}

export function normalizeLocale(locale) {
  if (!locale || typeof locale !== 'string') return DEFAULT_LOCALE
  const base = locale.split('-')[0].toLowerCase()
  return SUPPORTED_LOCALES.includes(base) ? base : DEFAULT_LOCALE
}

export function applyDocumentLocale(locale) {
  const normalized = normalizeLocale(locale)
  const root = document.documentElement
  root.lang = normalized
  root.dir = isRtlLocale(normalized) ? 'rtl' : 'ltr'
}

export function intlLocale(locale) {
  return normalizeLocale(locale) === 'ar' ? 'ar-BH' : 'en-BH'
}
