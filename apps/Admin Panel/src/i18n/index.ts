import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import {
  LOCALE_STORAGE_KEY,
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  applyDocumentLocale,
  normalizeLocale,
} from './constants';

import enCommon from './locales/en/common.json';
import enNav from './locales/en/nav.json';
import enAuth from './locales/en/auth.json';
import enDashboard from './locales/en/dashboard.json';
import enBookings from './locales/en/bookings.json';
import enCourts from './locales/en/courts.json';
import enPayments from './locales/en/payments.json';
import enMembers from './locales/en/members.json';
import enEquipment from './locales/en/equipment.json';
import enSchedule from './locales/en/schedule.json';
import enReports from './locales/en/reports.json';
import enSettings from './locales/en/settings.json';
import enNotifications from './locales/en/notifications.json';
import enAccount from './locales/en/account.json';
import enWebsite from './locales/en/website.json';
import enOffers from './locales/en/offers.json';
import enPartner from './locales/en/partner.json';
import enAdmin from './locales/en/admin.json';
import enNotFound from './locales/en/notFound.json';

import arCommon from './locales/ar/common.json';
import arNav from './locales/ar/nav.json';
import arAuth from './locales/ar/auth.json';
import arDashboard from './locales/ar/dashboard.json';
import arBookings from './locales/ar/bookings.json';
import arCourts from './locales/ar/courts.json';
import arPayments from './locales/ar/payments.json';
import arMembers from './locales/ar/members.json';
import arEquipment from './locales/ar/equipment.json';
import arSchedule from './locales/ar/schedule.json';
import arReports from './locales/ar/reports.json';
import arSettings from './locales/ar/settings.json';
import arNotifications from './locales/ar/notifications.json';
import arAccount from './locales/ar/account.json';
import arWebsite from './locales/ar/website.json';
import arOffers from './locales/ar/offers.json';
import arPartner from './locales/ar/partner.json';
import arAdmin from './locales/ar/admin.json';
import arNotFound from './locales/ar/notFound.json';

const resources = {
  en: {
    common: enCommon,
    nav: enNav,
    auth: enAuth,
    dashboard: enDashboard,
    bookings: enBookings,
    courts: enCourts,
    payments: enPayments,
    members: enMembers,
    equipment: enEquipment,
    schedule: enSchedule,
    reports: enReports,
    settings: enSettings,
    notifications: enNotifications,
    account: enAccount,
    website: enWebsite,
    offers: enOffers,
    partner: enPartner,
    admin: enAdmin,
    notFound: enNotFound,
  },
  ar: {
    common: arCommon,
    nav: arNav,
    auth: arAuth,
    dashboard: arDashboard,
    bookings: arBookings,
    courts: arCourts,
    payments: arPayments,
    members: arMembers,
    equipment: arEquipment,
    schedule: arSchedule,
    reports: arReports,
    settings: arSettings,
    notifications: arNotifications,
    account: arAccount,
    website: arWebsite,
    offers: arOffers,
    partner: arPartner,
    admin: arAdmin,
    notFound: arNotFound,
  },
};

const detector = new LanguageDetector();
detector.addDetector({
  name: 'padelLocale',
  lookup() {
    try {
      const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (stored) return normalizeLocale(stored);
    } catch {
      /* ignore */
    }
    return undefined;
  },
  cacheUserLanguage(lng: string) {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, normalizeLocale(lng));
    } catch {
      /* ignore */
    }
  },
});

void i18n
  .use(detector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: [...SUPPORTED_LOCALES],
    defaultNS: 'common',
    ns: Object.keys(resources.en),
    interpolation: { escapeValue: false },
    detection: {
      order: ['padelLocale', 'navigator'],
      caches: ['padelLocale'],
    },
  });

applyDocumentLocale(i18n.language);
i18n.on('languageChanged', applyDocumentLocale);

export { i18n, applyDocumentLocale, normalizeLocale, SUPPORTED_LOCALES, LOCALE_STORAGE_KEY };
export default i18n;
