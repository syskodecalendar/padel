export const CHECKOUT_CHANNEL_NAME = 'padel-benefit-checkout'
export const CHECKOUT_EVENT_KEY = 'padel-benefit-checkout-event'
export const CHECKOUT_SESSION_KEY = 'padel_benefit_checkout'

/**
 * Notify the tab that started checkout (BroadcastChannel + localStorage).
 * @param {{ outcome: string, trackId?: string | null, referenceNumber?: string | null, bookingId?: string | null, paymentId?: string | null }} payload
 */
export function notifyBenefitCheckoutComplete(payload) {
  const message = { type: 'checkout-complete', ts: Date.now(), ...payload }

  try {
    const channel = new BroadcastChannel(CHECKOUT_CHANNEL_NAME)
    channel.postMessage(message)
    channel.close()
  } catch {
    /* BroadcastChannel unavailable */
  }

  try {
    localStorage.setItem(CHECKOUT_EVENT_KEY, JSON.stringify(message))
  } catch {
    /* private mode / quota */
  }
}

export function clearCheckoutEventNotification() {
  try {
    localStorage.removeItem(CHECKOUT_EVENT_KEY)
  } catch {
    /* ignore */
  }
}

/**
 * @param {(message: Record<string, unknown>) => void} handler
 * @returns {() => void}
 */
export function subscribeBenefitCheckoutComplete(handler) {
  let channel = null

  const onMessage = (data) => {
    if (data?.type !== 'checkout-complete') return
    clearCheckoutEventNotification()
    handler(data)
  }

  try {
    const pending = localStorage.getItem(CHECKOUT_EVENT_KEY)
    if (pending) {
      onMessage(JSON.parse(pending))
    }
  } catch {
    /* ignore */
  }

  try {
    channel = new BroadcastChannel(CHECKOUT_CHANNEL_NAME)
    channel.onmessage = (event) => onMessage(event.data)
  } catch {
    /* BroadcastChannel unavailable */
  }

  const onStorage = (event) => {
    if (event.key !== CHECKOUT_EVENT_KEY || !event.newValue) return
    try {
      onMessage(JSON.parse(event.newValue))
    } catch {
      /* ignore */
    }
  }
  window.addEventListener('storage', onStorage)

  return () => {
    channel?.close()
    window.removeEventListener('storage', onStorage)
  }
}

export function readSharedCheckoutSession() {
  try {
    const raw = localStorage.getItem(CHECKOUT_SESSION_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function writeSharedCheckoutSession({ trackId, bookingId, paymentId }) {
  try {
    localStorage.setItem(
      CHECKOUT_SESSION_KEY,
      JSON.stringify({ trackId, bookingId, paymentId, ts: Date.now() })
    )
  } catch {
    /* ignore */
  }
}

export function clearSharedCheckoutSession() {
  try {
    localStorage.removeItem(CHECKOUT_SESSION_KEY)
  } catch {
    /* ignore */
  }
}

/** Payment tab opened from booking flow (opener or shared checkout flag). */
export function isPaymentPopupTab() {
  try {
    if (window.opener && !window.opener.closed) return true
  } catch {
    /* cross-origin opener */
  }
  return Boolean(readSharedCheckoutSession())
}

export function focusOpenerTab() {
  try {
    if (window.opener && !window.opener.closed) {
      window.opener.focus()
      return true
    }
  } catch {
    /* ignore */
  }
  return false
}

export function tryClosePaymentTab() {
  try {
    window.close()
    return true
  } catch {
    return false
  }
}
