const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function normalizeOrigin(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

const CSRF_EXEMPT_PREFIXES = [
  "/api/payments/benefit/response",
  "/api/payments/benefit/error",
  "/api/payments/benefit-gateway/response",
  "/api/payments/benefit-gateway/error",
  "/api/payments/benefit-gateway/return"
];

export function verifyCsrfOrigin(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  // Native clients have no Origin/Referer. Mobile ignores all auth cookies,
  // and authenticates only with explicit tokens, so cookie CSRF cannot apply.
  if (req.isMobileApi && !req.headers.origin && !req.headers.referer) return next();
  const requestPath = (req.originalUrl ?? req.url ?? req.path ?? "").split("?")[0];
  if (CSRF_EXEMPT_PREFIXES.some((prefix) => requestPath.startsWith(prefix))) return next();
  const allowed = (process.env.FRONTEND_URL ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .map(normalizeOrigin)
    .filter(Boolean);
  if (allowed.length === 0) return next();
  const origin = normalizeOrigin(req.headers.origin || req.headers.referer || "");
  if (!origin || !allowed.includes(origin)) {
    return res.status(403).json({ code: "CSRF_BLOCKED", error: "Request origin denied" });
  }
  return next();
}
