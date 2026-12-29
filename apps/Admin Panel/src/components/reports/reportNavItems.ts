import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  Users,
  Banknote,
  Grid3x3,
  ClipboardList,
  Shield,
  LayoutGrid,
  BadgePercent,
} from 'lucide-react';
import type { ReportScopeKey } from '../../constants/adminAccess';

export type ReportNavItem = {
  path: string;
  labelKey: string;
  shortLabelKey?: string;
  icon: LucideIcon;
  scope?: ReportScopeKey;
};

/** Single source for sidebar, sub-nav, and hub section links */
export const REPORT_NAV_ITEMS: ReportNavItem[] = [
  { path: '/reports', labelKey: 'reports.hub', shortLabelKey: 'reports.hub', icon: LayoutGrid },
  { path: '/reports/bookings', labelKey: 'reports.bookings', shortLabelKey: 'reports.bookingsShort', icon: ClipboardList },
  { path: '/reports/revenue', labelKey: 'reports.revenue', shortLabelKey: 'reports.revenue', icon: BarChart3, scope: 'reports_financial' },
  { path: '/reports/payments', labelKey: 'reports.payments', shortLabelKey: 'reports.payments', icon: Banknote, scope: 'reports_financial' },
  { path: '/reports/utilization', labelKey: 'reports.utilization', shortLabelKey: 'reports.utilizationShort', icon: Grid3x3 },
  { path: '/reports/offers', labelKey: 'reports.offers', shortLabelKey: 'reports.offersShort', icon: BadgePercent },
  { path: '/reports/customers', labelKey: 'reports.customers', shortLabelKey: 'reports.customers', icon: Users },
  { path: '/reports/operations', labelKey: 'reports.operations', shortLabelKey: 'reports.operations', icon: ClipboardList },
  { path: '/reports/audit', labelKey: 'reports.audit', shortLabelKey: 'reports.auditShort', icon: Shield, scope: 'reports_audit' },
];

export function filterReportNavItems(
  items: ReportNavItem[],
  hasScope: (scope: ReportScopeKey) => boolean,
): ReportNavItem[] {
  return items.filter((item) => !item.scope || hasScope(item.scope));
}
