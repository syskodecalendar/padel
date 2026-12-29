import { benefitPaymentApi } from '../api/client'
import {
  clearSharedCheckoutSession,
  readSharedCheckoutSession,
  subscribeBenefitCheckoutComplete,
  writeSharedCheckoutSession
} from './benefitCheckoutChannel'

/** Matches BookingContainer hosted-gateway poll (30 × 3s = 90s). */
export const DEFAULT_GATEWAY_POLL = { maxAttempts: 30, intervalMs: 3000 }

const TRACK_ID_KEY = 'benefit_checkout_track_id'
const BOOKING_ID_KEY = 'benefit_checkout_booking_id'
const PAYMENT_ID_KEY = 'benefit_checkout_payment_id'

const PAYMENT_WINDOW_NAME = 'padel-hosted-payment'

const INIT_BY_PROVIDER = {
  BENEFIT_GATEWAY: (ref, key) => benefitPaymentApi.initGateway(ref, key),
  EAZY_GATEWAY: (ref, key) => benefitPaymentApi.initEazyGateway(ref, key),
  APPLE_PAY: (ref, key) => benefitPaymentApi.initApplePay(ref, key)
}

export function isHostedRedirectProvider(provider) {
  return provider === 'BENEFIT_GATEWAY' || provider === 'EAZY_GATEWAY' || provider === 'APPLE_PAY'
}

function openPaymentPage(paymentPageUrl) {
  window.open(paymentPageUrl, PAYMENT_WINDOW_NAME)
}

function normalizeCheckoutRef(checkoutRef) {
  if (typeof checkoutRef === 'string') {
    return { bookingId: checkoutRef }
  }
  return checkoutRef ?? {}
}

export function persistCheckoutSession({ trackId, bookingId, paymentId }) {
  if (trackId) sessionStorage.setItem(TRACK_ID_KEY, trackId)
  if (bookingId) sessionStorage.setItem(BOOKING_ID_KEY, bookingId)
  if (paymentId) sessionStorage.setItem(PAYMENT_ID_KEY, paymentId)
  writeSharedCheckoutSession({ trackId, bookingId, paymentId })
}

export function readCheckoutSession() {
  const shared = readSharedCheckoutSession()
  return {
    trackId: sessionStorage.getItem(TRACK_ID_KEY) || shared?.trackId || null,
    bookingId: sessionStorage.getItem(BOOKING_ID_KEY) || shared?.bookingId || null,
    paymentId: sessionStorage.getItem(PAYMENT_ID_KEY) || shared?.paymentId || null
  }
}

export function clearCheckoutSession() {
  sessionStorage.removeItem(TRACK_ID_KEY)
  sessionStorage.removeItem(BOOKING_ID_KEY)
  sessionStorage.removeItem(PAYMENT_ID_KEY)
  clearSharedCheckoutSession()
}

export async function redirectToHostedPayment(provider, checkoutRef, idempotencyKey) {
  const initFn = INIT_BY_PROVIDER[provider] ?? INIT_BY_PROVIDER.BENEFIT_GATEWAY
  const ref = normalizeCheckoutRef(checkoutRef)
  const init = await initFn(ref, idempotencyKey)
  const paymentId = init.paymentId ?? ref.paymentId
  const bookingId = ref.bookingId
  if (init.alreadyConfirmed) {
    return { alreadyConfirmed: true, trackId: init.trackId, bookingId, paymentId }
  }
  if (!init.redirectUrl) {
    throw new Error('Payment page URL was not returned by the gateway')
  }
  persistCheckoutSession({ trackId: init.trackId, bookingId, paymentId })
  openPaymentPage(init.redirectUrl)
  return { redirecting: true, trackId: init.trackId, bookingId, paymentId }
}

export async function fetchPaymentStatus(trackId) {
  return benefitPaymentApi.getStatus(trackId)
}

export async function pollPaymentStatus(
  trackId,
  { maxAttempts = DEFAULT_GATEWAY_POLL.maxAttempts, intervalMs = DEFAULT_GATEWAY_POLL.intervalMs } = {}
) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const status = await fetchPaymentStatus(trackId)
    if (status.status === 'CONFIRMED') {
      return { ...status, outcome: 'success' }
    }
    if (status.status === 'FAILED' || status.status === 'CANCELLED') {
      return { ...status, outcome: 'failed' }
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
  return { trackId, outcome: 'pending', status: 'PENDING', retryable: true }
}

function matchesCheckoutMessage(msg, trackId, bookingId) {
  if (msg.trackId && trackId && msg.trackId !== trackId) return false
  if (!msg.trackId && msg.bookingId && bookingId && msg.bookingId !== bookingId) return false
  return true
}

/**
 * Resolves when the payment tab broadcasts completion or status polling finishes.
 */
export function waitForGatewayCheckout(
  trackId,
  { maxAttempts = DEFAULT_GATEWAY_POLL.maxAttempts, intervalMs = DEFAULT_GATEWAY_POLL.intervalMs, bookingId = null } = {}
) {
  let settled = false
  let unsubscribe = () => {}

  const done = new Promise((resolve) => {
    const finish = (result) => {
      if (settled) return
      settled = true
      unsubscribe()
      if (result.outcome === 'success' || result.outcome === 'failed') {
        clearCheckoutSession()
      }
      resolve(result)
    }

    unsubscribe = subscribeBenefitCheckoutComplete((msg) => {
      if (!matchesCheckoutMessage(msg, trackId, bookingId)) return
      if (msg.outcome === 'success') {
        finish({
          outcome: 'success',
          status: 'CONFIRMED',
          trackId: trackId ?? msg.trackId ?? null,
          bookingId: msg.bookingId ?? bookingId ?? null
        })
      } else if (msg.outcome === 'failed' || msg.outcome === 'cancelled') {
        finish({
          outcome: 'failed',
          status: msg.outcome === 'cancelled' ? 'CANCELLED' : 'FAILED',
          trackId: trackId ?? msg.trackId ?? null
        })
      }
      try {
        window.focus()
      } catch {
        /* ignore */
      }
    })

    pollPaymentStatus(trackId, { maxAttempts, intervalMs }).then(finish)
  })

  return done.finally(() => {
    unsubscribe()
  })
}
