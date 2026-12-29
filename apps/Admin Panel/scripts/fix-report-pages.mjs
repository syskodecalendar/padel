import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const reportsDir = path.join(__dirname, '../src/pages/reports');

const REPORT_PAGES = [
  { file: 'BookingsReportPage.tsx', titleKey: 'bookingsTitle', subtitleKey: 'bookingsSubtitle', crumb: 'bookings' },
  { file: 'RevenueReportPage.tsx', titleKey: 'revenueTitle', subtitleKey: 'revenueSubtitle', crumb: 'revenue' },
  { file: 'PaymentsReportPage.tsx', titleKey: 'paymentsTitle', subtitleKey: 'paymentsSubtitle', crumb: 'payments' },
  { file: 'UtilizationReportPage.tsx', titleKey: 'utilizationTitle', subtitleKey: 'utilizationSubtitle', crumb: 'utilization' },
  { file: 'CustomersReportPage.tsx', titleKey: 'customersTitle', subtitleKey: 'customersSubtitle', crumb: 'customers' },
  { file: 'OffersReportPage.tsx', titleKey: 'offersTitle', subtitleKey: 'offersSubtitle', crumb: 'offers' },
  { file: 'OperationsReportPage.tsx', titleKey: 'operationsTitle', subtitleKey: 'operationsSubtitle', crumb: 'operations' },
  { file: 'AuditReportPage.tsx', titleKey: 'auditTitle', subtitleKey: 'auditSubtitle', crumb: 'audit' },
];

for (const { file, titleKey, subtitleKey, crumb } of REPORT_PAGES) {
  const fp = path.join(reportsDir, file);
  let content = fs.readFileSync(fp, 'utf8');
  const exportName = file.replace('.tsx', '');
  const hook = `export const ${exportName}: React.FC = () => {
  const { t } = useTranslation(['reports', 'nav']);
  return (`;
  content = content.replace(
    new RegExp(`export const ${exportName}: React\\.FC = \\(\\) => \\(`),
    hook,
  );
  content = content.replace(
    /title="[^"]+"/,
    `title={t('${titleKey}')}`,
  );
  content = content.replace(
    /subtitle="[^"]+"/,
    `subtitle={t('${subtitleKey}')}`,
  );
  content = content.replace(
    /const REPORT_CRUMB = \[\{ label: 'Reports', to: '\/reports' \}, \{ label: '[^']+' \}\];/,
    `const REPORT_CRUMB = [{ label: t('nav:breadcrumbReports'), to: '/reports' }, { label: t('nav:reports.${crumb === 'bookings' ? 'bookingsShort' : crumb === 'utilization' ? 'utilizationShort' : crumb === 'audit' ? 'auditShort' : crumb}') }];`,
  );
  // Move REPORT_CRUMB inside component - fix by inlining breadcrumb
  if (content.includes('const REPORT_CRUMB')) {
    content = content.replace(
      /const REPORT_CRUMB = \[\{ label: 'Reports', to: '\/reports' \}, \{ label: '[^']+' \}\];\n\n/,
      '',
    );
    content = content.replace(
      /breadcrumb=\{REPORT_CRUMB\}/,
      `breadcrumb={[{ label: t('nav:breadcrumbReports'), to: '/reports' }, { label: t('nav:reports.${crumb === 'bookings' ? 'bookingsShort' : crumb === 'utilization' ? 'utilizationShort' : crumb === 'audit' ? 'auditShort' : crumb}') }]}`,
    );
  }
  if (!content.includes(');};')) {
    content = content.replace(
      /\n\);\n\nfunction /,
      '\n  );\n};\n\nfunction ',
    );
  }
  fs.writeFileSync(fp, content);
  console.log('fixed', file);
}
