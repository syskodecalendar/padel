const attempts = new Map();

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function keyFor(email, ip) {
  return `${email ?? "unknown"}:${ip ?? "unknown"}`;
}

export function assertLoginAllowed(email, ip) {
  const key = keyFor(email, ip);
  const bucket = attempts.get(key);
  if (!bucket) return;
  if (Date.now() > bucket.resetAt) {
    attempts.delete(key);
    return;
  }
  if (bucket.count >= MAX_ATTEMPTS) {
    const error = new Error("Too many failed login attempts. Try again later.");
    error.statusCode = 429;
    error.code = "AUTH_RATE_LIMITED";
    throw error;
  }
}

export function markLoginFailure(email, ip) {
  const key = keyFor(email, ip);
  const now = Date.now();
  const bucket = attempts.get(key);
  if (!bucket || now > bucket.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  bucket.count += 1;
}

export function clearLoginFailure(email, ip) {
  attempts.delete(keyFor(email, ip));
}
