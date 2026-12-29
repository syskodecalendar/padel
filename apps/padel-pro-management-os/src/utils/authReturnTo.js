/** Internal paths allowed as post-auth return targets. */
const ALLOWED_RETURN_PATHS = new Set(['/booking', '/booking-history'])

/**
 * Sanitize a candidate return path. Rejects external URLs and unknown routes.
 * @param {unknown} value
 * @returns {string | null}
 */
export function sanitizeReturnTo(value) {
  if (typeof value !== 'string' || !value) return null
  const trimmed = value.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null
  if (/^https?:\/\//i.test(trimmed)) return null
  const path = trimmed.split('?')[0].split('#')[0]
  if (!ALLOWED_RETURN_PATHS.has(path)) return null
  return path
}

/**
 * @param {string} [returnTo]
 * @returns {string}
 */
export function buildAuthHref(returnTo = '/booking') {
  const safe = sanitizeReturnTo(returnTo) ?? '/booking'
  return `/auth?returnTo=${encodeURIComponent(safe)}`
}

/**
 * Path for Book Court CTAs — booking is browsable without login.
 * @returns {string}
 */
export function getBookingEntryPath() {
  return '/booking'
}

/**
 * @param {(to: string) => void} navigate
 */
export function navigateToBooking(navigate) {
  navigate(getBookingEntryPath())
}

/**
 * Resolve return path from router location (state or query). Falls back to `/`.
 * @param {{ state?: { returnTo?: unknown }, search?: string } | null | undefined} location
 * @returns {string}
 */
export function resolveReturnToFromLocation(location) {
  const fromState = sanitizeReturnTo(location?.state?.returnTo)
  if (fromState) return fromState
  const params = new URLSearchParams(location?.search ?? '')
  const fromQuery = sanitizeReturnTo(params.get('returnTo'))
  if (fromQuery) return fromQuery
  return '/'
}
