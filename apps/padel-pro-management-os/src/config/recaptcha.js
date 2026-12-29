/** Public reCAPTCHA v2 site key (embedded at Vite build time). */
export const RECAPTCHA_SITE_KEY = (import.meta.env.VITE_RECAPTCHA_SITE_KEY ?? '').trim()

export const isRecaptchaConfigured = RECAPTCHA_SITE_KEY.length > 0
