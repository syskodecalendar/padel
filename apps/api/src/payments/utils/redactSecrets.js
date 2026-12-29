const SENSITIVE_KEYS = new Set([
  "password",
  "key",
  "terminalid",
  "tranportalid",
  "resourcekey",
  "benefit_password",
  "benefit_key",
  "benefit_terminal_id",
  "benefit_secret_token",
  "benefit_pay_secret_token",
  "secret_token",
  "secure_hash",
  "hashedstring"
]);

function redactValue(key, value) {
  if (value == null) return value;
  const normalized = String(key).toLowerCase();
  if (SENSITIVE_KEYS.has(normalized) || normalized.includes("password") || normalized.includes("secret")) {
    return "[REDACTED]";
  }
  if (typeof value === "object" && !Array.isArray(value)) {
    return redactSecrets(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => (typeof item === "object" ? redactSecrets(item) : item));
  }
  return value;
}

export function redactSecrets(payload) {
  if (payload == null || typeof payload !== "object") return payload;
  if (Array.isArray(payload)) {
    return payload.map((item) => redactSecrets(item));
  }
  const out = {};
  for (const [key, value] of Object.entries(payload)) {
    out[key] = redactValue(key, value);
  }
  return out;
}
