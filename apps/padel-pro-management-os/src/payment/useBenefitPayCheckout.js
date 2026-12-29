import { benefitPaymentApi } from '../api/client'
import { installBenefitPaySdkBridge } from './benefitPaySdkBridge'

const TRACK_ID_KEY = 'benefit_checkout_track_id'
const REFERENCE_KEY = 'benefit_checkout_reference_number'
const BOOKING_ID_KEY = 'benefit_checkout_booking_id'
const PAYMENT_ID_KEY = 'benefit_checkout_payment_id'
const PROVIDER_KEY = 'benefit_checkout_provider'

const JQUERY_URL = 'https://code.jquery.com/jquery-3.7.1.min.js'
const DEFAULT_INAPP_URL = '/benefitpay/InApp.min.js'

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve()
      return
    }
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error(`Failed to load script: ${src}`))
    document.head.appendChild(script)
  })
}

function normalizeCheckoutRef(checkoutRef) {
  if (typeof checkoutRef === 'string') {
    return { bookingId: checkoutRef }
  }
  return checkoutRef ?? {}
}

export function persistCheckoutSession({ trackId, referenceNumber, bookingId, paymentId, provider }) {
  if (trackId) sessionStorage.setItem(TRACK_ID_KEY, trackId)
  if (referenceNumber) sessionStorage.setItem(REFERENCE_KEY, referenceNumber)
  if (bookingId) sessionStorage.setItem(BOOKING_ID_KEY, bookingId)
  if (paymentId) sessionStorage.setItem(PAYMENT_ID_KEY, paymentId)
  if (provider) sessionStorage.setItem(PROVIDER_KEY, provider)
}

export function readCheckoutSession() {
  return {
    trackId: sessionStorage.getItem(TRACK_ID_KEY),
    referenceNumber: sessionStorage.getItem(REFERENCE_KEY),
    bookingId: sessionStorage.getItem(BOOKING_ID_KEY),
    paymentId: sessionStorage.getItem(PAYMENT_ID_KEY),
    provider: sessionStorage.getItem(PROVIDER_KEY)
  }
}

export function clearCheckoutSession() {
  sessionStorage.removeItem(TRACK_ID_KEY)
  sessionStorage.removeItem(REFERENCE_KEY)
  sessionStorage.removeItem(BOOKING_ID_KEY)
  sessionStorage.removeItem(PAYMENT_ID_KEY)
  sessionStorage.removeItem(PROVIDER_KEY)
}

async function ensureBenefitPaySdk(inAppJsUrl, checkoutUrl) {
  await loadScript(JQUERY_URL)
  const sdkUrl = inAppJsUrl?.startsWith('http') ? inAppJsUrl : (inAppJsUrl || DEFAULT_INAPP_URL)
  await loadScript(sdkUrl)
  if (typeof window.InApp?.open !== 'function') {
    throw new Error('BenefitPay SDK failed to load')
  }
  if (checkoutUrl) {
    window.InApp.endpoint = checkoutUrl
  }
  installBenefitPaySdkBridge()
}

function openInAppPopup(sessionParams) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      resolve(result)
    }
    window.InApp.open(
      sessionParams,
      (result) => finish({ kind: 'success', result }),
      (error) => finish({ kind: 'error', error, reason: 'popup_error' }),
      () => finish({ kind: 'close', reason: 'popup_closed' })
    )
  })
}

async function pollVerify(checkoutRef, { maxAttempts = 50, intervalMs = 3000 } = {}) {
  const ref = normalizeCheckoutRef(checkoutRef)
  const key = ref.paymentId ?? ref.bookingId ?? 'checkout'
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const result = await benefitPaymentApi.verifyBenefitPay(ref, `benefit-verify-${key}-${attempt}`)
    if (result.outcome === 'success') {
      return { ...result, outcome: 'success' }
    }
    if (result.outcome === 'failed') {
      return { ...result, outcome: 'failed' }
    }
    if (!result.retryable) {
      return { ...result, outcome: 'failed' }
    }
    await new Promise((r) => setTimeout(r, intervalMs))
  }
  return { outcome: 'pending', retryable: true, status: 'PENDING' }
}

export async function openBenefitPayCheckout(checkoutRef, idempotencyKey) {
  const ref = normalizeCheckoutRef(checkoutRef)
  const session = await benefitPaymentApi.createBenefitPaySession(ref, idempotencyKey)
  if (session.alreadyConfirmed) {
    return { alreadyConfirmed: true, referenceNumber: session.referenceNumber }
  }

  const referenceNumber = session.referenceNumber ?? session.sessionParams?.referenceNumber
  const paymentId = session.paymentId ?? ref.paymentId
  const bookingId = ref.bookingId
  persistCheckoutSession({
    referenceNumber,
    bookingId,
    paymentId,
    provider: 'BENEFIT_PAY'
  })

  await ensureBenefitPaySdk(session.inAppJsUrl, session.checkoutUrl)
  const popup = await openInAppPopup(session.sessionParams)

  if (popup.kind === 'close') {
    // Member may pay on the BenefitPay app after closing the QR popup — still check status.
    const verified = await pollVerify(ref, { maxAttempts: 20, intervalMs: 3000 })
    if (verified.outcome === 'success') {
      return { ...verified, referenceNumber, bookingId, paymentId }
    }
    return { outcome: 'failed', referenceNumber, bookingId, paymentId, reason: popup.reason ?? 'popup_closed' }
  }
  if (popup.kind === 'error') {
    const detail = popup.error?.message ?? popup.error?.status ?? String(popup.error ?? '')
    return {
      outcome: 'failed',
      referenceNumber,
      bookingId,
      paymentId,
      reason: 'popup_error',
      message: detail || 'BenefitPay rejected the session'
    }
  }

  const verified = await pollVerify(ref, { maxAttempts: 20, intervalMs: 3000 })
  return { ...verified, referenceNumber, bookingId, paymentId }
}

export async function pollBenefitPayStatus(checkoutRef, options) {
  return pollVerify(checkoutRef, options)
}
