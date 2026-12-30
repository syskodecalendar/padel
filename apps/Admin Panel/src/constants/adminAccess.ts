/** Canonical keys stored in AdminPermission.permissions (JSON). */
export const ADMIN_PAGE_DEFS = [
  { key: 'dashboard', label: 'Dashboard', path: '/dashboard' },
  { key: 'courts', label: 'Courts', path: '/courts' },
  { key: 'schedule', label: 'Schedule', path: '/schedule' },
  { key: 'bookings', label: 'Bookings', path: '/bookings' },
  { key: 'tournaments', label: 'Tournaments', path: '/tournaments' },
  { key: 'loyalty', label: 'Loyalty & Rewards', path: '/loyalty' },
  { key: 'feedback', label: 'Feedback', path: '/feedback' },
  { key: 'members', label: 'User Management', path: '/members' },
  { key: 'admin_management', label: 'Admin Management', path: '/admin-management' },
  { key: 'payments', label: 'Payments', path: '/payments' },
  { key: 'equipment', label: 'Add-ons & Equipment', path: '/equipment' },
  { key: 'partner_enquiries', label: 'Partner Enquiries', path: '/partner-enquiry' },
  { key: 'offer_management', label: 'Offer Management', path: '/offer-management' },
  { key: 'website_content', label: 'Website Content', path: '/website/about-facilities' },
  { key: 'reports', label: 'Reports', path: '/reports' },
  { key: 'notifications', label: 'Notifications', path: '/notifications' },
  { key: 'settings', label: 'Settings', path: '/settings' },
] as const;

export type AdminPageKey = (typeof ADMIN_PAGE_DEFS)[number]['key'];

export const ALL_ADMIN_PAGE_KEYS: AdminPageKey[] = ADMIN_PAGE_DEFS.map((d) => d.key);

const LABEL_TO_KEY = Object.fromEntries(ADMIN_PAGE_DEFS.map((d) => [d.label, d.key])) as Record<string, AdminPageKey>;
const KEY_TO_LABEL = Object.fromEntries(ADMIN_PAGE_DEFS.map((d) => [d.key, d.label])) as Record<string, string>;

/** Legacy seed / older rows used a mix of short keys; normalize to canonical keys. */
const LEGACY_KEY_ALIASES: Record<string, AdminPageKey> = {
  tournaments: 'tournaments',
  loyalty: 'loyalty',
  feedback: 'feedback',
  dashboard: 'dashboard',
  courts: 'courts',
  schedule: 'schedule',
  bookings: 'bookings',
  members: 'members',
  user_management: 'members',
  admin: 'admin_management',
  admin_management: 'admin_management',
  payments: 'payments',
  equipment: 'equipment',
  addons: 'equipment',
  partner_enquiries: 'partner_enquiries',
  partner_enquiry: 'partner_enquiries',
  offer_management: 'offer_management',
  offers: 'offer_management',
  website_content: 'website_content',
  about_facilities: 'website_content',
  reports: 'reports',
  notifications: 'notifications',
  settings: 'settings',
};

export function normalizeAdminPageKeys(raw: unknown): AdminPageKey[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (raw && typeof raw === 'object' && Array.isArray((raw as { pages?: unknown }).pages)) {
    list = (raw as { pages: unknown[] }).pages;
  }
  const out = new Set<AdminPageKey>();
  for (const item of list) {
    const s = String(item).trim();
    if (!s) continue;
    const lower = s.toLowerCase();
    if (LABEL_TO_KEY[s]) {
      out.add(LABEL_TO_KEY[s]);
      continue;
    }
    const via = LEGACY_KEY_ALIASES[lower];
    if (via) out.add(via);
  }
  const pages = [...out];
  if (
    pages.length > 0 &&
    !pages.includes('website_content') &&
    (pages.includes('offer_management') || pages.includes('partner_enquiries'))
  ) {
    pages.push('website_content');
  }
  return pages;
}

export function labelsToPageKeys(labels: string[]): AdminPageKey[] {
  const out = new Set<AdminPageKey>();
  for (const l of labels) {
    const k = LABEL_TO_KEY[l];
    if (k) out.add(k);
  }
  return [...out];
}

export function pageKeysToLabels(keys: string[]): string[] {
  return keys.map((k) => KEY_TO_LABEL[k] ?? k);
}

/** `null` page keys from API = unrestricted club admin (no row or legacy full access). */
export function hasAdminPageAccess(pageKeys: string[] | null | undefined, key: AdminPageKey): boolean {
  if (pageKeys == null) return true;
  if (pageKeys.includes('*')) return true;
  return pageKeys.includes(key);
}

export function hasAdminPathAccess(pageKeys: string[] | null | undefined, pathname: string): boolean {
  const p = pathname.split('?')[0] || '/';
  if (p === '/login' || p === '/') return true;
  if (p.startsWith('/account')) return true;
  const def = ADMIN_PAGE_DEFS.find((d) => p === d.path || p.startsWith(`${d.path}/`));
  if (!def) return true;
  return hasAdminPageAccess(pageKeys, def.key);
}

export function firstAccessibleAdminPath(pageKeys: string[] | null | undefined): string {
  for (const d of ADMIN_PAGE_DEFS) {
    if (hasAdminPageAccess(pageKeys, d.key)) return d.path;
  }
  return '/account';
}

/** Extra report capabilities stored in AdminPermission.permissions.scopes */
export const REPORT_SCOPE_DEFS = [
  { key: 'reports_financial', label: 'Financial reports (revenue & payments)' },
  { key: 'reports_export', label: 'Export spreadsheets' },
  { key: 'reports_audit', label: 'Audit logs' },
] as const;

export type ReportScopeKey = (typeof REPORT_SCOPE_DEFS)[number]['key'];

export function normalizeReportScopes(raw: unknown): ReportScopeKey[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set(REPORT_SCOPE_DEFS.map((d) => d.key));
  return [...new Set(raw.map((s) => String(s).trim()).filter((s) => allowed.has(s as ReportScopeKey)))] as ReportScopeKey[];
}

/** Mirrors API requireReportAccess / hasScope for admin UI. */
export function hasReportScope(
  pageKeys: string[] | null | undefined,
  scopes: ReportScopeKey[] | null | undefined,
  roleLabel: string | null | undefined,
  scope: ReportScopeKey
): boolean {
  if (pageKeys == null) return true;
  if (!hasAdminPageAccess(pageKeys, 'reports')) return false;
  const label = (roleLabel ?? '').toLowerCase();
  const isOwner = label === 'owner' || pageKeys.length >= 12;
  if (isOwner) return true;
  if (scopes?.includes(scope)) return true;
  if (scope === 'reports_financial' && pageKeys.includes('payments')) return true;
  return false;
}

export function canAccessReportsHub(
  pageKeys: string[] | null | undefined
): boolean {
  return hasAdminPageAccess(pageKeys, 'reports');
}
