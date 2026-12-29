const SITEVERIFY_URL = "https://www.google.com/recaptcha/api/siteverify";

let devSkipLogged = false;

function getSecretKey() {
  return process.env.RECAPTCHA_SECRET_KEY?.trim() || "";
}

function isProduction() {
  return process.env.NODE_ENV === "production";
}

/**
 * @param {string | undefined | null} token
 * @returns {Promise<{ ok: true } | { ok: false, status: number, error: string, errorCodes?: string[] }>}
 */
export async function verifyRecaptchaToken(token) {
  const secret = getSecretKey();

  if (!secret) {
    if (isProduction()) {
      return {
        ok: false,
        status: 503,
        error: "CAPTCHA not configured"
      };
    }
    if (!devSkipLogged) {
      devSkipLogged = true;
      console.warn("[recaptcha] RECAPTCHA_SECRET_KEY unset — skipping verification in non-production");
    }
    return { ok: true };
  }

  const trimmed = typeof token === "string" ? token.trim() : "";
  if (!trimmed) {
    return {
      ok: false,
      status: 400,
      error: "CAPTCHA verification failed"
    };
  }

  const body = new URLSearchParams({
    secret,
    response: trimmed
  });

  let data;
  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString()
    });
    data = await response.json();
  } catch {
    return {
      ok: false,
      status: 500,
      error: "CAPTCHA verification error"
    };
  }

  if (data?.success === true) {
    return { ok: true };
  }

  return {
    ok: false,
    status: 400,
    error: "CAPTCHA verification failed",
    errorCodes: Array.isArray(data?.["error-codes"]) ? data["error-codes"] : undefined
  };
}

/** @internal Reset log flag for tests */
export function resetRecaptchaDevSkipLog() {
  devSkipLogged = false;
}
