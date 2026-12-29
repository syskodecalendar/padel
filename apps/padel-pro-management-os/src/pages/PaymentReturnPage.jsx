import { useLayoutEffect, useState } from 'react'

import { Link, useSearchParams } from 'react-router-dom'

import { useTranslation } from 'react-i18next'

import SEO from '../components/shared/SEO'

import logoImage from '../assets/padel-logo-nobg.png'

import {

  focusOpenerTab,

  isPaymentPopupTab,

  notifyBenefitCheckoutComplete,

  tryClosePaymentTab

} from '../payment/benefitCheckoutChannel'

import {

  fetchPaymentStatus,

  readCheckoutSession

} from '../payment/useBenefitHostedCheckout'

import { benefitPaymentApi, bookingApi } from '../api/client'



const CLOSE_RETRY_MS = 250

const CLOSE_RETRY_MAX = 12



function mapUrlOutcome(urlOutcome) {

  if (urlOutcome === 'success') return 'success'

  if (urlOutcome === 'failed' || urlOutcome === 'cancelled' || urlOutcome === 'canceled') return 'failed'

  return 'pending'

}



async function resolveOutcome(urlOutcome, trackId, paymentId) {

  const mapped = mapUrlOutcome(urlOutcome)

  const lookup = trackId || paymentId



  // Always verify against the API when we can — CAPTURED payments sometimes return

  // outcome=failed with an empty/misleading trackId from callback catch paths.

  if (lookup) {

    try {

      const status = await fetchPaymentStatus(lookup)

      if (status.status === 'CONFIRMED') return 'success'

      if (mapped === 'success') return 'success'

      if (status.status === 'FAILED' || status.status === 'CANCELLED') return 'failed'

    } catch {

      /* fall through to URL mapping */

    }

  }



  if (mapped === 'success' || mapped === 'failed') return mapped

  return 'pending'

}



function scheduleCloseRetries(onGiveUp) {

  let attempts = 0

  const timer = window.setInterval(() => {

    attempts += 1

    focusOpenerTab()

    tryClosePaymentTab()

    if (attempts >= CLOSE_RETRY_MAX) {

      window.clearInterval(timer)

      onGiveUp()

    }

  }, CLOSE_RETRY_MS)

  return () => window.clearInterval(timer)

}



export default function PaymentReturnPage() {

  const { t } = useTranslation('payment')

  const [searchParams] = useSearchParams()

  const [closeBlocked, setCloseBlocked] = useState(false)



  useLayoutEffect(() => {

    let cancelled = false

    let stopRetries = () => {}



    const urlTrackId = searchParams.get('trackId') || searchParams.get('trackid')

    const urlOutcome = searchParams.get('outcome')

    const urlBookingId = searchParams.get('bookingId')

    const urlPaymentId = searchParams.get('paymentId')



    const session = readCheckoutSession()

    const trackId = urlTrackId || session.trackId

    const bookingId = urlBookingId || session.bookingId

    const paymentId = urlPaymentId || session.paymentId

    const isPopup = isPaymentPopupTab()



    async function runPopupHandoff() {

      const initial = mapUrlOutcome(urlOutcome)

      notifyBenefitCheckoutComplete({

        outcome: initial,

        trackId,

        bookingId,

        paymentId

      })

      focusOpenerTab()

      tryClosePaymentTab()



      stopRetries = scheduleCloseRetries(() => {

        if (!cancelled) setCloseBlocked(true)

      })



      const verified = await resolveOutcome(urlOutcome, trackId, paymentId)

      if (!cancelled && verified !== initial) {

        notifyBenefitCheckoutComplete({

          outcome: verified,

          trackId,

          bookingId,

          paymentId

        })

      }

    }



    async function runStandaloneReturn() {

      if (!trackId && !paymentId) {

        setCloseBlocked(true)

        return

      }

      const outcome = await resolveOutcome(urlOutcome, trackId, paymentId)

      if (outcome === 'failed') {

        if (paymentId && !bookingId) {

          try {

            await benefitPaymentApi.cancelPendingCheckout(paymentId)

          } catch {

            /* ignore */

          }

        } else if (bookingId) {

          try {

            await bookingApi.releaseUnpaidBooking(bookingId)

          } catch {

            /* ignore */

          }

        }

      }

      setCloseBlocked(true)

    }



    if (isPopup || trackId || bookingId || paymentId || urlOutcome) {

      if (isPopup) {

        runPopupHandoff()

      } else {

        runStandaloneReturn()

      }

    } else {

      setCloseBlocked(true)

    }



    return () => {

      cancelled = true

      stopRetries()

    }

  }, [searchParams])



  if (!closeBlocked) {

    return (

      <div className="section-shell py-16">

        <SEO title={t('seoReturningTitle')} description={t('seoReturningDescription')} image={logoImage} />

        <div className="mx-auto max-w-lg rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] p-8 text-center">

          <p className="text-sm text-[var(--kc-text-variant)]">{t('returningToBookingTab')}</p>

        </div>

      </div>

    )

  }



  return (

    <div className="section-shell py-16">

      <SEO title={t('seoCloseTabTitle')} description={t('seoReturningDescription')} image={logoImage} />

      <div className="mx-auto max-w-lg rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] p-8 text-center">

        <h1 className="font-display text-2xl font-bold uppercase text-[var(--kc-text)]">{t('paymentFinishedTitle')}</h1>

        <p className="mt-3 text-sm text-[var(--kc-text-variant)]">

          {t('paymentFinishedBody')}

        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">

          <button

            type="button"

            onClick={() => tryClosePaymentTab()}

            className="rounded-full bg-[var(--kc-primary)] px-5 py-2 text-xs font-bold uppercase tracking-[0.2em] text-[var(--kc-text)]"

          >

            {t('closeThisTab')}

          </button>

          <Link

            to="/booking-history"

            className="rounded-full border border-[var(--kc-outline)] px-5 py-2 text-xs font-bold uppercase tracking-[0.2em] text-[var(--kc-text)]"

          >

            {t('bookingHistoryLink')}

          </Link>

        </div>

      </div>

    </div>

  )

}


