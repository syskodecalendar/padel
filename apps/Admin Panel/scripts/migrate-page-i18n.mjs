/**
 * Bulk-adds useTranslation to Admin Panel pages and replaces hero/header strings.
 * Run: node scripts/migrate-page-i18n.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pagesDir = path.join(__dirname, '../src/pages');

const PAGE_NS = {
  'dashboard/DashboardPage.tsx': 'dashboard',
  'bookings/BookingsPage.tsx': 'bookings',
  'courts/CourtsPage.tsx': 'courts',
  'payments/PaymentsPage.tsx': 'payments',
  'members/MembersPage.tsx': 'members',
  'equipment/EquipmentPage.tsx': 'equipment',
  'schedule/SchedulePage.tsx': 'schedule',
  'notifications/NotificationsPage.tsx': 'notifications',
  'account/AccountPage.tsx': 'account',
  'offers/OffersPage.tsx': 'offers',
  'partner-enquiry/PartnerEnquiryPage.tsx': 'partner',
  'admin-management/AdminManagementPage.tsx': 'admin',
  'coaches/CoachesPage.tsx': 'members',
  'website/AboutFacilitiesPage.tsx': 'website',
  'reports/ReportsHubPage.tsx': 'reports',
  'reports/BookingsReportPage.tsx': 'reports',
  'reports/RevenueReportPage.tsx': 'reports',
  'reports/PaymentsReportPage.tsx': 'reports',
  'reports/UtilizationReportPage.tsx': 'reports',
  'reports/CustomersReportPage.tsx': 'reports',
  'reports/OffersReportPage.tsx': 'reports',
  'reports/OperationsReportPage.tsx': 'reports',
  'reports/AuditReportPage.tsx': 'reports',
};

const HERO_REPLACEMENTS = {
  'dashboard/DashboardPage.tsx': [
    [/filterReportNavItems\(\s*REPORT_NAV_ITEMS\.filter\(\(i\) => i\.path !== '\/reports'\)\.slice\(0, 3\),\s*reportAccess\.hasScope,\s*\)\.map\(\(i\) => \(\{ path: i\.path, label: i\.shortLabel \?\? i\.label, icon: i\.icon \}\)\)/g,
      `filterReportNavItems(
      REPORT_NAV_ITEMS.filter((i) => i.path !== '/reports').slice(0, 3),
      reportAccess.hasScope,
    ).map((i) => ({ path: i.path, label: t(i.shortLabelKey ?? i.labelKey, { ns: 'nav' }), icon: i.icon }))`],
    [/'Schedule', icon: Calendar/g, `t('quickSchedule'), icon: Calendar`],
    [/'Bookings', icon: ClipboardList/g, `t('quickBookings'), icon: ClipboardList`],
    [/'Payments', icon: Banknote/g, `t('quickPayments'), icon: Banknote`],
    [/'Reports', icon: TrendingUp/g, `t('quickReports'), icon: TrendingUp`],
  ],
  'reports/ReportsHubPage.tsx': [
    [/title="Reports"/g, `title={t('hubTitle')}`],
    [/subtitle="Analytics, exports, and operational insights"/g, `subtitle={t('hubSubtitle')}`],
    [/\{s\.label\}/g, `{t(s.labelKey, { ns: 'nav' })}`],
    [/'Overview'/g, `t('tabOverview')`],
    [/'All reports'/g, `t('tabAllReports')`],
    [/'Recognized revenue today'/g, `t('kpiRecognizedRevenueToday', { defaultValue: 'Recognized revenue today' })`],
  ],
};

function ensureTranslationHook(content, ns) {
  if (content.includes('useTranslation')) return content;
  if (!content.includes("from 'react-i18next'")) {
    content = content.replace(
      /^(import React[^\n]*\n)/m,
      `$1import { useTranslation } from 'react-i18next';\n`,
    );
  }
  const exportMatch = content.match(/export const (\w+): React\.FC[^=]*= \(\) => \{/);
  if (exportMatch) {
    const hook = `\n  const { t } = useTranslation(['${ns}', 'common', 'nav']);\n`;
    content = content.replace(exportMatch[0], exportMatch[0] + hook);
  }
  return content;
}

for (const [rel, ns] of Object.entries(PAGE_NS)) {
  const file = path.join(pagesDir, rel);
  if (!fs.existsSync(file)) continue;
  let content = fs.readFileSync(file, 'utf8');
  content = ensureTranslationHook(content, ns);
  const reps = HERO_REPLACEMENTS[rel];
  if (reps) {
    for (const [pattern, replacement] of reps) {
      content = content.replace(pattern, replacement);
    }
  }
  fs.writeFileSync(file, content);
  console.log('patched', rel);
}

// Components
const components = [
  ['components/notifications/NotificationBellDropdown.tsx', 'notifications'],
  ['components/notifications/BookingNotificationCard.tsx', 'notifications'],
  ['components/bookings/BookingAddonDetails.tsx', 'bookings'],
  ['components/reports/ReportsPageShell.tsx', 'reports'],
];

const srcDir = path.join(__dirname, '../src');
for (const [rel, ns] of components) {
  const file = path.join(srcDir, rel);
  if (!fs.existsSync(file)) continue;
  let content = fs.readFileSync(file, 'utf8');
  content = ensureTranslationHook(content, ns);
  fs.writeFileSync(file, content);
  console.log('patched', rel);
}

console.log('done');
