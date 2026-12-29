import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import {
  LOCALE_STORAGE_KEY,
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  applyDocumentLocale,
  normalizeLocale,
} from './constants.js'

import enCommon from './locales/en/common.json'
import enNav from './locales/en/nav.json'
import enAuth from './locales/en/auth.json'
import enBooking from './locales/en/booking.json'
import enHome from './locales/en/home.json'
import enAbout from './locales/en/about.json'
import enContact from './locales/en/contact.json'
import enTerms from './locales/en/terms.json'
import enSponsorship from './locales/en/sponsorship.json'
import enSettings from './locales/en/settings.json'
import enPayment from './locales/en/payment.json'
import enHistory from './locales/en/history.json'

import arCommon from './locales/ar/common.json'
import arNav from './locales/ar/nav.json'
import arAuth from './locales/ar/auth.json'
import arBooking from './locales/ar/booking.json'
import arHome from './locales/ar/home.json'
import arAbout from './locales/ar/about.json'
import arContact from './locales/ar/contact.json'
import arTerms from './locales/ar/terms.json'
import arSponsorship from './locales/ar/sponsorship.json'
import arSettings from './locales/ar/settings.json'
import arPayment from './locales/ar/payment.json'
import arHistory from './locales/ar/history.json'

const resources = {
  en: {
    common: enCommon,
    nav: enNav,
    auth: enAuth,
    booking: enBooking,
    home: enHome,
    about: enAbout,
    contact: enContact,
    terms: enTerms,
    sponsorship: enSponsorship,
    settings: enSettings,
    payment: enPayment,
    history: enHistory,
  },
  ar: {
    common: arCommon,
    nav: arNav,
    auth: arAuth,
    booking: arBooking,
    home: arHome,
    about: arAbout,
    contact: arContact,
    terms: arTerms,
    sponsorship: arSponsorship,
    settings: arSettings,
    payment: arPayment,
    history: arHistory,
  },
}

const detector = new LanguageDetector()
detector.addDetector({
  name: 'padelLocale',
  lookup() {
    try {
      const stored = localStorage.getItem(LOCALE_STORAGE_KEY)
      if (stored) return normalizeLocale(stored)
    } catch {
      /* ignore */
    }
    return undefined
  },
  cacheUserLanguage(lng) {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, normalizeLocale(lng))
    } catch {
      /* ignore */
    }
  },
})

i18n
  .use(detector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: SUPPORTED_LOCALES,
    defaultNS: 'common',
    ns: Object.keys(resources.en),
    interpolation: { escapeValue: false },
    detection: {
      order: ['padelLocale', 'navigator'],
      caches: ['padelLocale'],
    },
  })

applyDocumentLocale(i18n.language)
i18n.on('languageChanged', applyDocumentLocale)

function applyClubDefaultLanguage() {
  try {
    if (localStorage.getItem(LOCALE_STORAGE_KEY)) return
  } catch {
    /* ignore */
  }
  const apiBase = typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL
    ? import.meta.env.VITE_API_URL
    : 'http://localhost:4000/api'
  fetch(`${apiBase}/settings/public`)
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const lang = normalizeLocale(data?.websiteLanguage)
      if (lang && lang !== i18n.language) {
        void i18n.changeLanguage(lang)
      }
    })
    .catch(() => {
      /* keep default */
    })
}

applyClubDefaultLanguage()

export { i18n, applyDocumentLocale, normalizeLocale, SUPPORTED_LOCALES, LOCALE_STORAGE_KEY }
export default i18n
