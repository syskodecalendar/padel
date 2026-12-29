import { decodeAdminPermissions } from "../utils/adminPermissionCodec.js";
import { HttpError } from "../errors/httpError.js";

const FINANCIAL_SCOPES = new Set(["reports_financial"]);
const EXPORT_SCOPES = new Set(["reports_export"]);
const AUDIT_SCOPES = new Set(["reports_audit"]);

function getPermissionContext(user) {
  if (!user || user.role !== "CLUB_ADMIN") {
    return { pages: [], scopes: [], roleLabel: "", isOwner: false };
  }
  const raw = user.adminPermission?.permissions;
  const decoded = decodeAdminPermissions(raw);
  const pages = decoded.pages ?? [];
  const scopes = Array.isArray(decoded.scopes) ? decoded.scopes : [];
  const roleLabel = String(decoded.roleLabel ?? "");
  const isOwner = roleLabel.toLowerCase() === "owner" || pages.length >= 12;
  return { pages, scopes, roleLabel, isOwner };
}

function hasScope(ctx, scope) {
  if (ctx.isOwner) return true;
  if (ctx.scopes.includes(scope)) return true;
  if (scope === "reports_financial" && ctx.pages.includes("payments")) return true;
  return false;
}

export function requireReportAccess(scope = "reports") {
  return (req, _res, next) => {
    if (!req.user || req.user.role !== "CLUB_ADMIN") {
      return next(HttpError.forbidden("Admin access required", "FORBIDDEN"));
    }
    const ctx = getPermissionContext(req.user);
    const legacyFullAdmin = !req.user.adminPermission;
    if (legacyFullAdmin || ctx.isOwner || ctx.pages.includes("reports")) {
      if (!legacyFullAdmin && FINANCIAL_SCOPES.has(scope) && !hasScope(ctx, "reports_financial") && !ctx.isOwner) {
        return next(HttpError.forbidden("Financial report access required", "REPORTS_FINANCIAL_DENIED"));
      }
      if (!legacyFullAdmin && EXPORT_SCOPES.has(scope) && !hasScope(ctx, "reports_export") && !ctx.isOwner) {
        return next(HttpError.forbidden("Export access required", "REPORTS_EXPORT_DENIED"));
      }
      if (!legacyFullAdmin && AUDIT_SCOPES.has(scope) && !hasScope(ctx, "reports_audit") && !ctx.isOwner) {
        return next(HttpError.forbidden("Audit report access required", "REPORTS_AUDIT_DENIED"));
      }
      req.reportAccess = ctx;
      return next();
    }
    return next(HttpError.forbidden("Reports access required", "REPORTS_DENIED"));
  };
}

export function attachReportScopesToPermissions(pages, roleLabel, extraScopes = []) {
  const scopes = [...new Set(extraScopes)];
  const label = String(roleLabel ?? "").toLowerCase();
  if (label === "owner" || pages.includes("reports")) {
    if (!scopes.includes("reports_financial") && (label === "owner" || pages.includes("payments"))) {
      scopes.push("reports_financial");
    }
    if (!scopes.includes("reports_export") && label === "owner") {
      scopes.push("reports_export");
    }
    if (!scopes.includes("reports_audit") && label === "owner") {
      scopes.push("reports_audit");
    }
  }
  return scopes;
}
