export const LOCALE_STORAGE_KEY = 'padel.locale';
export const SUPPORTED_LOCALES = ['en', 'ar'] as const;
export const DEFAULT_LOCALE = 'en';

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export function isRtlLocale(locale: string): boolean {
  return locale === 'ar';
}

export function normalizeLocale(locale?: string | null): SupportedLocale {
  if (!locale || typeof locale !== 'string') return DEFAULT_LOCALE;
  const base = locale.split('-')[0].toLowerCase();
  return SUPPORTED_LOCALES.includes(base as SupportedLocale) ? (base as SupportedLocale) : DEFAULT_LOCALE;
}

export function applyDocumentLocale(locale: string): void {
  const normalized = normalizeLocale(locale);
  const root = document.documentElement;
  root.lang = normalized;
  root.dir = isRtlLocale(normalized) ? 'rtl' : 'ltr';
}

export function intlLocale(locale?: string | null): string {
  return normalizeLocale(locale) === 'ar' ? 'ar-BH' : 'en-BH';
}
