import { AnimatePresence, motion } from 'framer-motion'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, Link } from 'react-router-dom'
import { useBooking } from '../../booking/context/BookingContext'
import { useAuth } from '../../context/AuthContext.jsx'
import { useAppData } from '../../context/AppDataContext.jsx'
import AddOnSelector from './AddOnSelector'
import AnimatedSectionWrapper from './AnimatedSectionWrapper'
import CourtCardGrid from './CourtCardGrid'
import DateSelector from './DateSelector'
import DurationSelector from './DurationSelector'
import StickyBookingBar from './StickyBookingBar'
import TimeSlotGrid from './TimeSlotGrid'
import { formatBhd } from '../../utils/currency'
import { bookingApi, benefitPaymentApi } from '../../api/client'
import { redirectToHostedPayment, waitForGatewayCheckout, DEFAULT_GATEWAY_POLL, isHostedRedirectProvider } from '../../payment/useHostedGatewayCheckout'
import { openBenefitPayCheckout } from '../../payment/useBenefitPayCheckout'
import { addonLinesFromBookingRow, resolveCheckoutAddonLines } from '../../booking/addonSummary'
import BookingAddonSummarySection from './BookingAddonSummarySection'
import AppliedOfferBanner from './AppliedOfferBanner'
import { getPaymentProviderLogo } from '../../payment/paymentProviderLogos'

function formatHostedCheckoutError(
  err: unknown,
  t: (key: string, options?: Record<string, unknown>) => string,
  fallbackKey: 'payment:paymentCouldNotStart' | 'payment:couldNotRedirect'
) {
  if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'PAYMENT_RISK_LOCKED') {
    const retryAfterSeconds = Number((err as { retryAfterSeconds?: number }).retryAfterSeconds ?? 0)
    const minutes = Math.max(1, Math.ceil((Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : 900) / 60))
    return t('payment:paymentRiskLocked', { minutes })
  }
  const msg = err instanceof Error ? err.message : t(fallbackKey)
  if (fallbackKey === 'payment:paymentCouldNotStart') {
    return t('payment:paymentCouldNotStartHint', { message: msg })
  }
  return t('payment:couldNotRedirectHint', { message: msg })
}

function QuotePriceBreakdown({ quote }: { quote: ReturnType<typeof useBooking>['quote'] }) {
  const { t, i18n } = useTranslation(['booking', 'payment'])
  if (!quote) return null
  const subtotal = Number(quote.subtotalMinor ?? 0) / 100
  const addonTotal = Number(quote.addonMinor ?? 0) / 100
  const discount = Number(quote.discountMinor ?? 0) / 100
  return (
    <>
      <div className="flex justify-between">
        <span className="text-[var(--kc-text-variant)]">{t('booking:courtHire')}</span>
        <span className="font-semibold text-[var(--kc-text)]">{formatBhd(subtotal, i18n.language)}</span>
      </div>
      {addonTotal > 0 ? (
        <div className="flex justify-between">
          <span className="text-[var(--kc-text-variant)]">{t('booking:addons')}</span>
          <span className="font-semibold text-[var(--kc-text)]">{formatBhd(addonTotal, i18n.language)}</span>
        </div>
      ) : null}
      {quote.appliedOffer && discount > 0 ? (
        <div className="flex justify-between text-[var(--kc-primary)]">
          <span>
            {t('booking:offer')}
            <span className="block text-[11px] font-normal text-[var(--kc-text-variant)]">{quote.appliedOffer.title}</span>
          </span>
          <span className="font-semibold">−{formatBhd(discount, i18n.language)}</span>
        </div>
      ) : null}
    </>
  )
}

function BookingContainer() {
  const navigate = useNavigate()
  const { t, i18n } = useTranslation(['booking', 'payment', 'common'])
  const { isLoggedIn, isAuthReady } = useAuth()
  const { bookingsOpen, paymentOptions } = useAppData()
  const {
    isReadyToBook,
    state,
    recentBooking,
    bookingHistory,
    confirmBooking,
    refreshRecentBookingAfterPayment,
    markRecentBookingConfirmed,
    refreshAvailability,
    resetBookingFlowAfterSuccess,
    isSubmittingBooking,
    bookingError,
    bookableEquipment,
    quote,
  } = useBooking()
  const cashEnabled = paymentOptions?.CASH_ON_ARRIVAL !== false
  const [showPaymentConfirmModal, setShowPaymentConfirmModal] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showBookingsClosedModal, setShowBookingsClosedModal] = useState(false)
  const [showLoginRequiredModal, setShowLoginRequiredModal] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE' | 'CASH_ON_ARRIVAL'>('ONLINE')
  const [onlinePaymentProvider, setOnlinePaymentProvider] = useState<'BENEFIT_GATEWAY' | 'BENEFIT_PAY' | 'EAZY_GATEWAY' | 'APPLE_PAY' | null>(null)
  const [availableProviders, setAvailableProviders] = useState<Array<{ id: string; label: string; mode: string; configured?: boolean }>>([])
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const onlineEnabled = availableProviders.length > 0

  useEffect(() => {
    if (onlineEnabled) {
      setPaymentMethod((current) => (current === 'CASH_ON_ARRIVAL' && cashEnabled ? current : 'ONLINE'))
      return
    }
    if (cashEnabled) {
      setPaymentMethod('CASH_ON_ARRIVAL')
    }
  }, [onlineEnabled, cashEnabled])

  const abandonCheckout = async (created: { paymentId?: string | null; bookingId?: string | null }) => {
    try {
      if (created.paymentId && !created.bookingId) {
        await benefitPaymentApi.cancelPendingCheckout(created.paymentId)
      } else if (created.bookingId) {
        await bookingApi.releaseUnpaidBooking(created.bookingId)
      }
      await refreshAvailability()
    } catch {
      /* checkout may already be cancelled */
    }
  }

  const refreshAvailableProviders = useCallback(() => {
    benefitPaymentApi.getAvailableProviders().then((res) => {
      const providers = Array.isArray(res?.providers) ? res.providers : []
      setAvailableProviders(providers)
      setOnlinePaymentProvider((current) => {
        if (current && providers.some((p) => p.id === current)) return current
        return (providers[0]?.id as 'BENEFIT_GATEWAY' | 'BENEFIT_PAY' | 'EAZY_GATEWAY' | 'APPLE_PAY') ?? null
      })
    }).catch(() => {
      setAvailableProviders([])
    })
  }, [])

  useEffect(() => {
    refreshAvailableProviders()
  }, [refreshAvailableProviders])

  const checkoutAddonLines = useMemo(
    () =>
      resolveCheckoutAddonLines({
        quoteAddonLines: quote?.addonLines,
        addons: state.addons,
        equipment: bookableEquipment,
        durationMinutes: state.duration?.minutes ?? 60,
      }),
    [quote?.addonLines, state.addons, bookableEquipment, state.duration?.minutes],
  )

  const successAddonLines = useMemo(
    () => addonLinesFromBookingRow(recentBooking),
    [recentBooking],
  )

  const unlocks = useMemo(
    () => ({
      showSlots: Boolean(state.date),
      showDuration: Boolean(state.date && state.time),
      showCourts: Boolean(state.date && state.time && state.duration != null),
      showAddons: Boolean(state.date && state.time && state.duration && state.court),
    }),
    [state],
  )

  // Prompt login after court selection when the guest is not signed in.
  useEffect(() => {
    if (!isAuthReady || isLoggedIn) return
    if (state.court?.id) {
      setShowLoginRequiredModal(true)
    }
  }, [state.court?.id, isLoggedIn, isAuthReady])

  const openSuccessFlow = () => {
    if (!isReadyToBook) return
    if (!isAuthReady) return
    if (!isLoggedIn) {
      setShowLoginRequiredModal(true)
      return
    }
    if (!bookingsOpen) {
      setShowBookingsClosedModal(true)
      return
    }
    refreshAvailableProviders()
    setShowPaymentConfirmModal(true)
  }

  const resolveBookingIdAfterPayment = async (
    explicitId: string | null | undefined,
    created: { paymentId?: string | null; bookingId?: string | null },
    lookupId?: string | null
  ) => {
    if (explicitId) return explicitId
    if (created.bookingId) return created.bookingId
    const lookup = lookupId ?? created.paymentId
    if (!lookup) return null
    try {
      const status = await benefitPaymentApi.getStatus(lookup)
      return status.bookingId ?? null
    } catch {
      return null
    }
  }

  const openOnlinePaymentSuccessModal = async (
    created: { paymentId?: string | null; bookingId?: string | null },
    bookingId?: string | null,
    lookupId?: string | null
  ) => {
    const resolvedId = await resolveBookingIdAfterPayment(bookingId, created, lookupId)
    if (resolvedId) {
      await refreshRecentBookingAfterPayment(resolvedId)
    } else {
      markRecentBookingConfirmed()
    }
    setShowPaymentModal(true)
    await resetBookingFlowAfterSuccess()
  }

  const runHostedCheckoutFlow = async (
    provider: 'BENEFIT_GATEWAY' | 'EAZY_GATEWAY' | 'APPLE_PAY',
    created: { paymentId?: string | null; bookingId?: string | null },
    checkoutRef: { paymentId?: string; bookingId?: string },
    checkoutKey: string
  ) => {
    const idempotencyPrefix = provider === 'EAZY_GATEWAY'
      ? 'eazy-init'
      : provider === 'APPLE_PAY'
        ? 'apple-pay-init'
        : 'benefit-init'
    const redirect = await redirectToHostedPayment(provider, checkoutRef, `${idempotencyPrefix}-${checkoutKey}`)
    if (redirect.alreadyConfirmed) {
      await openOnlinePaymentSuccessModal(
        created,
        redirect.bookingId ?? null,
        redirect.trackId ?? created.paymentId
      )
      return
    }
    if (!redirect.trackId) return
    const status = await waitForGatewayCheckout(redirect.trackId, {
      ...DEFAULT_GATEWAY_POLL,
      bookingId: redirect.bookingId ?? created.bookingId ?? null
    })
    if (status.outcome === 'success') {
      await openOnlinePaymentSuccessModal(
        created,
        status.bookingId ?? null,
        redirect.trackId
      )
      return
    }
    await abandonCheckout(created)
    const providerLabel = provider === 'EAZY_GATEWAY'
      ? t('payment:providerCreditCard')
      : provider === 'APPLE_PAY'
        ? t('payment:providerApplePay')
        : t('payment:providerCard')
    setPaymentError(
      status.outcome === 'pending'
        ? t('payment:paymentNotCompletedInTime')
        : t('payment:paymentNotCompleted', { provider: providerLabel })
    )
    setShowPaymentConfirmModal(true)
  }

  const handlePaymentConfirmSubmit = async () => {
    setPaymentError(null)
    if (paymentMethod === 'ONLINE' && availableProviders.length > 0 && !onlinePaymentProvider) {
      setPaymentError(t('payment:selectOnlinePayment'))
      return
    }
    const selectedProvider = availableProviders.find((p) => p.id === onlinePaymentProvider)
    if (paymentMethod === 'ONLINE' && selectedProvider?.configured === false) {
      setPaymentError(t('payment:providerNotAvailable'))
      return
    }
    try {
      const created = await confirmBooking({
        paymentMethod,
        onlinePaymentProvider: paymentMethod === 'ONLINE' ? onlinePaymentProvider ?? undefined : undefined,
      })
      setShowPaymentConfirmModal(false)
      if (created?.requiresPaymentCheckout && (created?.paymentId || created?.bookingId)) {
        setPaymentMethod('ONLINE')
        const checkoutRef = created.paymentId
          ? { paymentId: created.paymentId }
          : { bookingId: created.bookingId! }
        const checkoutKey = created.paymentId ?? created.bookingId!
        const provider = created.paymentProvider ?? created.paymentMeta?.provider
        if (provider === 'BENEFIT_PAY') {
          try {
            const result = await openBenefitPayCheckout(checkoutRef, `benefitpay-init-${checkoutKey}`)
            if (result.outcome === 'success' || result.alreadyConfirmed) {
              await openOnlinePaymentSuccessModal(
                created,
                result.bookingId ?? null,
                result.referenceNumber ?? result.paymentId ?? created.paymentId
              )
            } else {
              const detail = 'message' in result && result.message ? `: ${result.message}` : ''
              await abandonCheckout(created)
              setPaymentError(t('payment:paymentWasNotCompleted', { detail }))
              setShowPaymentConfirmModal(true)
            }
          } catch (err) {
            await abandonCheckout(created)
            setPaymentError(formatHostedCheckoutError(err, t, 'payment:paymentCouldNotStart'))
            setShowPaymentConfirmModal(true)
          }
          return
        }
        if (isHostedRedirectProvider(provider)) {
          try {
            await runHostedCheckoutFlow(
              provider as 'BENEFIT_GATEWAY' | 'EAZY_GATEWAY' | 'APPLE_PAY',
              created,
              checkoutRef,
              checkoutKey
            )
          } catch (err) {
            await abandonCheckout(created)
            setPaymentError(formatHostedCheckoutError(err, t, 'payment:couldNotRedirect'))
            setShowPaymentConfirmModal(true)
          }
          return
        }
        return
      }
      if (created?.requiresPaymentRedirect && (created?.paymentId || created?.bookingId)) {
        setPaymentMethod('ONLINE')
        const checkoutRef = created.paymentId
          ? { paymentId: created.paymentId }
          : { bookingId: created.bookingId! }
        const checkoutKey = created.paymentId ?? created.bookingId!
        const redirectProvider = (created.paymentProvider ?? created.paymentMeta?.provider ?? 'BENEFIT_GATEWAY') as 'BENEFIT_GATEWAY' | 'EAZY_GATEWAY' | 'APPLE_PAY'
        try {
          await runHostedCheckoutFlow(
            isHostedRedirectProvider(redirectProvider) ? redirectProvider : 'BENEFIT_GATEWAY',
            created,
            checkoutRef,
            checkoutKey
          )
        } catch (err) {
          await abandonCheckout(created)
          setPaymentError(formatHostedCheckoutError(err, t, 'payment:couldNotRedirect'))
          setShowPaymentConfirmModal(true)
        }
        return
      }
      setPaymentMethod('ONLINE')
      setShowPaymentModal(true)
    } catch {
      /* bookingError set in context */
    }
  }

  const isCashPending = recentBooking?.paymentStatus === 'Pending'

  const closeSuccessModal = () => {
    setShowPaymentModal(false)
    void resetBookingFlowAfterSuccess()
    navigate('/', { replace: true })
  }

  return (
    <>
      <div className="section-shell py-8 pb-24 sm:py-12 sm:pb-28">
        {!bookingsOpen ? (
          <div
            role="status"
            className="mb-6 rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] px-4 py-3 text-center text-sm text-[var(--kc-text-variant)]"
          >
            {t('booking:previewModeBanner')}
          </div>
        ) : null}
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
          <div className="space-y-10 sm:space-y-14">
            <AnimatedSectionWrapper visible>
              <DateSelector />
            </AnimatedSectionWrapper>
            <AnimatedSectionWrapper visible={unlocks.showSlots}>
              <TimeSlotGrid />
            </AnimatedSectionWrapper>
            <AnimatedSectionWrapper visible={unlocks.showDuration}>
              <div>
                <p className="mb-2 text-[10px] uppercase tracking-[0.25em] text-[var(--kc-primary)]">{t('booking:step03')}</p>
                <h2 className="font-display text-2xl font-bold uppercase text-[var(--kc-text)] sm:text-3xl">{t('booking:selectDuration')}</h2>
                <DurationSelector />
              </div>
            </AnimatedSectionWrapper>
            <AnimatedSectionWrapper visible={unlocks.showCourts}>
              <CourtCardGrid />
            </AnimatedSectionWrapper>
            <AnimatedSectionWrapper visible={unlocks.showAddons}>
              <div className="space-y-4">
                <AppliedOfferBanner />
                <AddOnSelector />
              </div>
            </AnimatedSectionWrapper>
            <AnimatedSectionWrapper visible={isLoggedIn && bookingHistory.length > 0}>
              <div className="rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] p-4">
                <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--kc-primary)]">{t('booking:recentBookings')}</p>
                <div className="mt-3 space-y-2">
                  {bookingHistory.slice(0, 3).map((booking) => (
                    <div key={booking.id} className="flex items-center justify-between rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-3 py-2 text-sm">
                      <div>
                        <p className="font-semibold text-[var(--kc-text)]">{t('booking:recentBookingLine', { courtName: booking.courtName, slotLabel: booking.slotLabel })}</p>
                        <p className="text-xs text-[var(--kc-text-variant)]">{booking.dateLabel}</p>
                      </div>
                      <span className="font-display text-[var(--kc-primary)]">{formatBhd(booking.totalAmount, i18n.language)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </AnimatedSectionWrapper>
          </div>
          <StickyBookingBar onConfirm={openSuccessFlow} />
        </div>
      </div>

      <AnimatePresence>
        {showLoginRequiredModal ? (
          <>
            <motion.button
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowLoginRequiredModal(false)}
              className="fixed inset-0 z-[70] bg-[#1A1718]/45 backdrop-blur-sm"
              aria-label={t('common:closeDialog')}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="login-required-title"
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="fixed left-1/2 top-1/2 z-[80] w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] p-6 shadow-[0_30px_90px_rgba(0,0,0,0.65)]"
            >
              <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--kc-primary)]">{t('booking:accountRequiredEyebrow')}</p>
              <h3 id="login-required-title" className="font-display mt-2 text-xl font-bold uppercase text-[var(--kc-text)] sm:text-2xl">
                {t('booking:loginRequiredTitle')}
              </h3>
              <p className="mt-2 text-sm text-[var(--kc-text-variant)]">
                {t('booking:loginRequiredBody')}
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowLoginRequiredModal(false)
                    navigate('/auth?returnTo=%2Fbooking', { state: { returnTo: '/booking' } })
                  }}
                  className="rounded-full bg-[var(--kc-primary)] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.2em] text-[var(--kc-text)]"
                >
                  {t('booking:goToLogin')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowLoginRequiredModal(false)}
                  className="rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.2em] text-[var(--kc-text)]"
                >
                  {t('common:cancel')}
                </button>
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {showBookingsClosedModal ? (
          <>
            <motion.button
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowBookingsClosedModal(false)}
              className="fixed inset-0 z-[70] bg-[#1A1718]/45 backdrop-blur-sm"
              aria-label={t('common:closeDialog')}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="bookings-closed-title"
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="fixed left-1/2 top-1/2 z-[80] w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] p-6 shadow-[0_30px_90px_rgba(0,0,0,0.65)]"
            >
              <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--kc-primary)]">{t('booking:bookingsClosedEyebrow')}</p>
              <h3 id="bookings-closed-title" className="font-display mt-2 text-xl font-bold uppercase text-[var(--kc-text)] sm:text-2xl">
                {t('booking:bookingsClosedTitle')}
              </h3>
              <p className="mt-2 text-sm text-[var(--kc-text-variant)]">
                {t('booking:bookingsClosedBody')}
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowBookingsClosedModal(false)}
                  className="rounded-full bg-[var(--kc-primary)] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.2em] text-[var(--kc-text)]"
                >
                  {t('booking:bookingsClosedGotIt')}
                </button>
                <Link
                  to="/contact"
                  onClick={() => setShowBookingsClosedModal(false)}
                  className="rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.2em] text-[var(--kc-text)]"
                >
                  {t('booking:bookingsClosedContact')}
                </Link>
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {showPaymentConfirmModal ? (
          <>
            <motion.button
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowPaymentConfirmModal(false)}
              className="fixed inset-0 z-[70] bg-[#1A1718]/45 backdrop-blur-sm"
              aria-label={t('common:closeDialog')}
            />
            <div className="fixed inset-0 z-[80] overflow-y-auto p-3 sm:flex sm:items-center sm:justify-center sm:overflow-hidden sm:p-4 pointer-events-none">
              <div className="flex min-h-full items-center justify-center sm:contents">
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby="payment-confirm-title"
                initial={{ opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.98 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-auto flex w-full max-w-md flex-col rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] shadow-[0_24px_64px_rgba(0,0,0,0.55)] sm:max-h-[min(92dvh,34rem)] sm:overflow-hidden"
              >
                <div className="shrink-0 border-b border-[var(--kc-outline)] px-4 py-3 sm:px-5">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--kc-primary)]">{t('payment:checkoutEyebrow')}</p>
                  <h3 id="payment-confirm-title" className="font-display mt-1 text-lg font-bold uppercase leading-tight text-[var(--kc-text)] sm:text-xl">
                    {t('payment:paymentConfirmationTitle')}
                  </h3>
                  <p className="mt-1 text-xs leading-snug text-[var(--kc-text-variant)] sm:text-sm">
                    {t('payment:paymentConfirmationSubtitle')}
                  </p>
                </div>

                <div className="custom-scrollbar-thin space-y-3 px-4 py-3 sm:min-h-0 sm:flex-1 sm:overflow-y-auto sm:px-5">
                  <div className="rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] p-3 text-xs sm:text-sm">
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--kc-text-variant)]">{t('payment:labelCourt')}</dt>
                        <dd className="truncate font-semibold text-[var(--kc-text)]">{state.court?.name ?? t('booking:summaryEmpty')}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--kc-text-variant)]">{t('payment:labelDate')}</dt>
                        <dd className="truncate font-semibold text-[var(--kc-text)]">{state.date?.dateLabel ?? t('booking:summaryEmpty')}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--kc-text-variant)]">{t('payment:labelSlot')}</dt>
                        <dd className="truncate font-semibold text-[var(--kc-text)]">{state.time?.label ?? t('booking:summaryEmpty')}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--kc-text-variant)]">{t('payment:labelDuration')}</dt>
                        <dd className="truncate font-semibold text-[var(--kc-text)]">{state.duration ? t('common:minutesShort', { count: state.duration.minutes }) : t('booking:summaryEmpty')}</dd>
                      </div>
                      {state.privacyCurtainsRequested ? (
                        <div className="min-w-0 col-span-2">
                          <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--kc-text-variant)]">{t('booking:summaryPrivacyCurtains')}</dt>
                          <dd className="truncate font-semibold text-[var(--kc-text)]">{t('booking:summaryPrivacyCurtainsRequested')}</dd>
                        </div>
                      ) : null}
                    </dl>
                    <div className="mt-2 border-t border-[var(--kc-outline)] pt-2">
                      <BookingAddonSummarySection lines={checkoutAddonLines} />
                    </div>
                    <div className="mt-2 space-y-1 border-t border-[var(--kc-outline)] pt-2">
                      <QuotePriceBreakdown quote={quote} />
                      <div className="flex justify-between pt-1">
                        <span className="font-display text-xs uppercase text-[var(--kc-text)] sm:text-sm">{t('payment:totalDue')}</span>
                        <span className="font-display text-sm text-[var(--kc-primary)] sm:text-base">{formatBhd(state.totalPrice, i18n.language)}</span>
                      </div>
                    </div>
                  </div>

                  <fieldset className="block text-left">
                    <legend className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--kc-text-variant)]">
                      {t('payment:paymentMethod')}
                    </legend>
                    <div className={`grid grid-cols-1 gap-1.5 ${onlineEnabled && cashEnabled ? 'sm:grid-cols-2' : ''}`}>
                      {onlineEnabled ? (
                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-2.5 py-2 text-xs has-[:checked]:border-[var(--kc-primary)] sm:text-sm">
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="ONLINE"
                            checked={paymentMethod === 'ONLINE'}
                            onChange={() => setPaymentMethod('ONLINE')}
                            className="accent-[var(--kc-primary)]"
                          />
                          <span className="text-[var(--kc-text)]">{t('payment:paymentOptions')}</span>
                        </label>
                      ) : null}
                      {cashEnabled ? (
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-2.5 py-2 text-xs has-[:checked]:border-[var(--kc-primary)] sm:text-sm">
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="CASH_ON_ARRIVAL"
                          checked={paymentMethod === 'CASH_ON_ARRIVAL'}
                          onChange={() => setPaymentMethod('CASH_ON_ARRIVAL')}
                          className="accent-[var(--kc-primary)]"
                        />
                        <span className="text-[var(--kc-text)]">{t('payment:payOnArrival')}</span>
                      </label>
                      ) : null}
                    </div>
                    {!onlineEnabled && !cashEnabled ? (
                      <p className="mt-2 text-xs text-[var(--kc-error)]">
                        {t('payment:noPaymentMethodsAvailable', { defaultValue: 'No payment methods are available. Please contact the club.' })}
                      </p>
                    ) : null}
                    {onlineEnabled && paymentMethod === 'ONLINE' && availableProviders.length > 0 ? (
                      <div className="mt-2 grid grid-cols-1 gap-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--kc-text-variant)]">
                          {t('payment:onlineOption')}
                        </p>
                        {availableProviders.map((provider) => {
                          const providerLogo = getPaymentProviderLogo(provider.id)
                          const unavailable = provider.configured === false
                          return (
                          <label
                            key={provider.id}
                            className={`flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-2.5 py-2 text-xs has-[:checked]:border-[var(--kc-primary)] sm:text-sm${unavailable ? ' opacity-60' : ''}`}
                          >
                            <input
                              type="radio"
                              name="onlinePaymentProvider"
                              value={provider.id}
                              checked={onlinePaymentProvider === provider.id}
                              onChange={() => setOnlinePaymentProvider(provider.id as 'BENEFIT_GATEWAY' | 'BENEFIT_PAY' | 'EAZY_GATEWAY' | 'APPLE_PAY')}
                              className="accent-[var(--kc-primary)]"
                            />
                            {providerLogo ? (
                              <span className="flex h-6 w-10 shrink-0 items-center">
                                <img
                                  src={providerLogo.src}
                                  alt={providerLogo.alt}
                                  className={`max-w-full object-contain object-left ${providerLogo.imgClassName ?? 'h-6 w-auto'}`}
                                  loading="lazy"
                                  decoding="async"
                                />
                              </span>
                            ) : null}
                            <span className="min-w-0 flex-1 text-[var(--kc-text)]">
                              {provider.label}
                              {unavailable ? t('payment:providerSetupPending') : ''}
                            </span>
                          </label>
                          )
                        })}
                      </div>
                    ) : null}
                  </fieldset>

                  {bookingError ? (
                    <p className="text-xs text-red-500 sm:text-sm" role="alert">
                      {bookingError}
                    </p>
                  ) : null}

                  {paymentError ? (
                    <p className="text-xs text-red-500 sm:text-sm" role="alert">
                      {paymentError}
                    </p>
                  ) : null}
                </div>

                <div className="shrink-0 flex flex-wrap gap-2 border-t border-[var(--kc-outline)] px-4 py-3 sm:px-5">
                  <button
                    type="button"
                    disabled={isSubmittingBooking}
                    onClick={handlePaymentConfirmSubmit}
                    className="rounded-full bg-[var(--kc-primary)] px-4 py-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--kc-text)] disabled:opacity-60 sm:px-5 sm:text-xs"
                  >
                    {isSubmittingBooking
                      ? t('common:processing')
                      : paymentMethod === 'CASH_ON_ARRIVAL'
                        ? t('payment:reserveCourt')
                        : t('payment:confirmPayment')}
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingBooking}
                    onClick={() => {
                      bookingApi.abandonCheckout({
                        lastStep: 'checkout_closed',
                        courtId: state.court?.id,
                        startTime: state.time?.startTimeIso,
                        payload: { paymentMethod }
                      }).catch(() => undefined)
                      setShowPaymentConfirmModal(false)
                    }}
                    className="rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-4 py-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--kc-text)] sm:px-5 sm:text-xs"
                  >
                    {t('common:cancel')}
                  </button>
                </div>
              </motion.div>
              </div>
            </div>
          </>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {showPaymentModal ? (
          <>
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeSuccessModal}
              className="fixed inset-0 z-[70] bg-[#1A1718]/45 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="fixed left-1/2 top-1/2 z-[80] w-[min(92vw,540px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] p-6 shadow-[0_30px_90px_rgba(0,0,0,0.65)]"
            >
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--kc-primary)]/20 text-[var(--kc-primary)]">
                ✓
              </div>
              <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--kc-primary)]">
                {isCashPending ? t('payment:bookingReservedEyebrow') : t('payment:paymentStatusEyebrow')}
              </p>
              <h3 className="font-display mt-2 text-2xl font-bold uppercase text-[var(--kc-text)]">
                {isCashPending ? t('payment:payAtClubTitle') : t('payment:paymentConfirmedTitle')}
              </h3>
              <p className="mt-2 text-sm text-[var(--kc-text-variant)]">
                {isCashPending ? t('payment:payAtClubBody') : t('payment:paymentConfirmedBody')}
              </p>

              <div className="mt-5 space-y-2 rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--kc-text-variant)]">{t('payment:labelCourt')}</span>
                  <span className="font-semibold text-[var(--kc-text)]">{recentBooking?.courtName ?? t('booking:summaryEmpty')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--kc-text-variant)]">{t('payment:labelDate')}</span>
                  <span className="font-semibold text-[var(--kc-text)]">{recentBooking?.dateLabel ?? t('booking:summaryEmpty')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--kc-text-variant)]">{t('payment:labelSlot')}</span>
                  <span className="font-semibold text-[var(--kc-text)]">{recentBooking?.slotLabel ?? t('booking:summaryEmpty')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--kc-text-variant)]">{t('payment:labelDuration')}</span>
                  <span className="font-semibold text-[var(--kc-text)]">
                    {recentBooking?.durationMinutes != null ? t('common:minutesShort', { count: recentBooking.durationMinutes }) : t('booking:summaryEmpty')}
                  </span>
                </div>
                <BookingAddonSummarySection lines={successAddonLines} />
                <div className="flex justify-between border-t border-[var(--kc-outline)] pt-2">
                  <span className="font-display uppercase text-[var(--kc-text)]">
                    {isCashPending ? t('payment:totalDueAtClub') : t('payment:totalPaid')}
                  </span>
                  <span className="font-display text-[var(--kc-primary)]">
                    {formatBhd(Number(recentBooking?.totalAmount ?? 0), i18n.language)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--kc-text-variant)]">{t('payment:labelReference')}</span>
                  <span className="font-semibold text-[var(--kc-text)]">{recentBooking?.id ?? t('booking:summaryEmpty')}</span>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  onClick={closeSuccessModal}
                  className="rounded-full bg-[var(--kc-primary)] px-5 py-2 text-xs font-bold uppercase tracking-[0.2em] text-[var(--kc-text)]"
                >
                  {t('common:done')}
                </button>
                <button
                  onClick={closeSuccessModal}
                  className="rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-5 py-2 text-xs font-bold uppercase tracking-[0.2em] text-[var(--kc-text)]"
                >
                  {t('common:close')}
                </button>
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>
    </>
  )
}

export default BookingContainer
