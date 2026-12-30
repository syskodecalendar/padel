const CANONICAL_KEYS = new Set([
  "tournaments",
  "loyalty",
  "feedback",
  "dashboard",
  "courts",
  "schedule",
  "bookings",
  "members",
  "admin_management",
  "payments",
  "equipment",
  "partner_enquiries",
  "offer_management",
  "website_content",
  "reports",
  "notifications",
  "settings"
]);

const LABEL_TO_KEY = {
  Tournaments: "tournaments",
  "Loyalty & Rewards": "loyalty",
  Feedback: "feedback",
  Dashboard: "dashboard",
  Courts: "courts",
  Schedule: "schedule",
  Bookings: "bookings",
  "User Management": "members",
  "Admin Management": "admin_management",
  Payments: "payments",
  "Add-ons & Equipment": "equipment",
  "Partner Enquiries": "partner_enquiries",
  "Offer Management": "offer_management",
  "Website Content": "website_content",
  Reports: "reports",
  Notifications: "notifications",
  Settings: "settings"
};

const LEGACY_ALIASES = {
  dashboard: "dashboard",
  courts: "courts",
  schedule: "schedule",
  bookings: "bookings",
  members: "members",
  user_management: "members",
  admin: "admin_management",
  admin_management: "admin_management",
  payments: "payments",
  equipment: "equipment",
  addons: "equipment",
  partner_enquiries: "partner_enquiries",
  partner_enquiry: "partner_enquiries",
  offer_management: "offer_management",
  offers: "offer_management",
  website_content: "website_content",
  about_facilities: "website_content",
  reports: "reports",
  notifications: "notifications",
  settings: "settings"
};

/** Roles that always receive the growth sections, including accounts saved before those pages existed. */
export function isFullAdminRole(roleLabel) {
  return ["owner", "super admin"].includes(String(roleLabel ?? "").trim().toLowerCase());
}

function normalizeKeyToken(token) {
  const s = String(token ?? "").trim();
  if (!s) return null;
  if (LABEL_TO_KEY[s]) return LABEL_TO_KEY[s];
  const lower = s.toLowerCase();
  if (LEGACY_ALIASES[lower]) return LEGACY_ALIASES[lower];
  if (CANONICAL_KEYS.has(lower)) return lower;
  return null;
}

/**
 * @param {unknown} raw Prisma Json: string[] legacy, or { pages: string[], roleLabel?: string }
 * @returns {{ pages: string[], roleLabel: string }}
 */
const REPORT_SCOPES = new Set(["reports_financial", "reports_export", "reports_audit"]);

export function decodeAdminPermissions(raw) {
  let list = [];
  if (Array.isArray(raw)) list = raw;
  else if (raw && typeof raw === "object" && Array.isArray(raw.pages)) list = raw.pages;
  const pages = [...new Set(list.map(normalizeKeyToken).filter(Boolean))];
  let scopes = [];
  if (raw && typeof raw === "object" && Array.isArray(raw.scopes)) {
    scopes = [...new Set(raw.scopes.map((s) => String(s).trim()).filter((s) => REPORT_SCOPES.has(s)))];
  }
  // Grant Website Content to admins who already have other Growth-section access (pre–website_content migrations).
  if (
    pages.length > 0 &&
    !pages.includes("website_content") &&
    (pages.includes("offer_management") || pages.includes("partner_enquiries"))
  ) {
    pages.push("website_content");
  }
  const roleLabel =
    raw && typeof raw === "object" && typeof raw.roleLabel === "string" && raw.roleLabel.trim()
      ? raw.roleLabel.trim()
      : "Admin";
  if (isFullAdminRole(roleLabel)) {
    for (const key of ["tournaments", "loyalty", "feedback"]) if (!pages.includes(key)) pages.push(key);
  }
  return { pages, roleLabel, scopes };
}

export function encodeAdminPermissions({ pages, roleLabel, scopes }) {
  const normalized = [...new Set((pages ?? []).map(normalizeKeyToken).filter(Boolean))].sort();
  const normalizedScopes = [...new Set((scopes ?? []).map((s) => String(s).trim()).filter((s) => REPORT_SCOPES.has(s)))].sort();
  return {
    pages: normalized,
    roleLabel: typeof roleLabel === "string" && roleLabel.trim() ? roleLabel.trim() : "Admin",
    scopes: normalizedScopes
  };
}
