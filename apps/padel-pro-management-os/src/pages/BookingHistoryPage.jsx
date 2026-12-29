import { useMemo, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import SEO from '../components/shared/SEO'
import logoImage from '../assets/padel-logo-nobg.png'
import { CLUB_CONTACT } from '../config/clubContact'
import { formatBhd } from '../utils/currency'
import { formatClubDateFromIso, formatClubSlotRangeFromIso, hasClubSlotEnded } from '../utils/time'
import { useAppData } from '../context/AppDataContext.jsx'
import { redirectToHostedPayment, waitForGatewayCheckout, isHostedRedirectProvider } from '../payment/useHostedGatewayCheckout'
import { openBenefitPayCheckout } from '../payment/useBenefitPayCheckout'

const TABS = {
  upcoming: 'upcoming',
  past: 'past',
}

function statusStyles(status) {
  if (status === 'Confirmed')
    return 'bg-[color-mix(in_srgb,var(--kc-secondary)_22%,transparent)] text-[var(--kc-text)]'
  if (status === 'Completed')
    return 'bg-[color-mix(in_srgb,var(--kc-primary)_18%,transparent)] text-[var(--kc-text)]'
  return 'bg-[color-mix(in_srgb,#ef4444_15%,transparent)] text-[var(--kc-text)]'
}

function paymentBadgeStyles(paymentStatus) {
  if (paymentStatus === 'Pending')
    return 'bg-[color-mix(in_srgb,#f59e0b_18%,transparent)] text-[var(--kc-text)]'
  if (paymentStatus === 'Confirmed')
    return 'bg-[color-mix(in_srgb,var(--kc-secondary)_22%,transparent)] text-[var(--kc-text)]'
  return 'bg-[color-mix(in_srgb,#ef4444_12%,transparent)] text-[var(--kc-text-variant)]'
}

function mapPaymentStatus(raw) {
  if (raw === 'PENDING') return 'Pending'
  if (raw === 'CONFIRMED') return 'Confirmed'
  if (raw === 'FAILED') return 'Failed'
  if (raw === 'CANCELLED') return 'Cancelled'
  if (raw === 'REFUNDED') return 'Refunded'
  return null
}

function mapBookingRow(row, locale) {
  const isCancelled = row.status === 'CANCELLED'
  const isCompleted = row.status === 'COMPLETED'
  const startMs = new Date(row.startTime).getTime()
  const endMs = new Date(row.endTime).getTime()
  const paymentStatus = mapPaymentStatus(row.paymentStatus)
  const paymentMethod = row.payment?.method ?? row.paymentMethod ?? null
  const paymentProvider = row.payment?.provider ?? null
  return {
    id: row.id,
    court: row.court?.name ?? null,
    dateLabel: formatClubDateFromIso(row.startTime, locale),
    slotLabel: formatClubSlotRangeFromIso(row.startTime, row.endTime),
    status: isCancelled ? 'Cancelled' : isCompleted ? 'Completed' : 'Confirmed',
    paymentStatus,
    paymentMethod,
    paymentProvider,
    totalAmount: Number(row.totalAmount ?? 0),
    startMs,
    endMs,
    endIso: row.endTime,
  }
}

function bookingStatusLabel(status, t) {
  if (status === 'Confirmed') return t('statusConfirmed')
  if (status === 'Completed') return t('statusCompleted')
  if (status === 'Cancelled') return t('statusCancelled')
  return status
}

function paymentStatusLabel(status, t) {
  if (status === 'Pending') return t('paymentPending')
  if (status === 'Confirmed') return t('paymentConfirmed')
  if (status === 'Failed') return t('paymentFailed')
  if (status === 'Cancelled') return t('paymentCancelled')
  if (status === 'Refunded') return t('paymentRefunded')
  return status
}

function BookingCard({ booking, onContactCancel, onCompletePayment, paymentLoadingId, now }) {
  const { t, i18n } = useTranslation(['history', 'common'])
  const slotHasPassed = hasClubSlotEnded(booking.endIso, new Date(now))
  const needsOnlinePayment =
    booking.paymentStatus === 'Pending' &&
    (booking.paymentMethod === 'BENEFIT_PAY' ||
      booking.paymentMethod === 'BENEFIT_GATEWAY' ||
      booking.paymentMethod === 'ONLINE')

  return (
    <article className="relative overflow-hidden rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] ring-1 ring-[color-mix(in_srgb,var(--kc-primary)_35%,transparent)]">
      <div className="absolute left-0 top-0 h-full w-1 bg-[var(--kc-primary)]" aria-hidden />
      <div className="p-5 pl-6 sm:p-6 sm:pl-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--kc-text-variant)]">{booking.id}</p>
            <h2 className="mt-1 font-display text-xl font-bold tracking-tight text-[var(--kc-text)] sm:text-2xl">{booking.court ?? t('defaultCourt')}</h2>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span
              className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${statusStyles(booking.status)}`}
            >
              {bookingStatusLabel(booking.status, t)}
            </span>
            {booking.paymentStatus ? (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${paymentBadgeStyles(booking.paymentStatus)}`}
              >
                {t('payStatus', { status: paymentStatusLabel(booking.paymentStatus, t) })}
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface)]/80 px-4 py-3">
            <span className="mt-0.5 text-[var(--kc-primary)]" aria-hidden>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
              </svg>
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--kc-text-variant)]">{t('labelDate')}</p>
              <p className="mt-0.5 text-sm font-medium text-[var(--kc-text)]">{booking.dateLabel}</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface)]/80 px-4 py-3">
            <span className="mt-0.5 text-[var(--kc-primary)]" aria-hidden>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--kc-text-variant)]">{t('labelSlot')}</p>
              <p className="mt-0.5 text-sm font-medium text-[var(--kc-text)]">{booking.slotLabel}</p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--kc-outline)] pt-5">
          <p className="font-display text-lg font-semibold text-[var(--kc-primary)]">{formatBhd(booking.totalAmount, i18n.language)}</p>
          <div className="flex flex-wrap gap-2">
            {needsOnlinePayment ? (
              <button
                type="button"
                disabled={paymentLoadingId === booking.id}
                className="rounded-full bg-[var(--kc-primary)] px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-[var(--kc-text)] disabled:opacity-60"
                onClick={() => onCompletePayment(booking)}
              >
                {paymentLoadingId === booking.id ? t('redirecting') : t('completePayment')}
              </button>
            ) : null}
            {!slotHasPassed ? (
              <button
                type="button"
                className="rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-[var(--kc-text)] transition hover:border-[var(--kc-primary)]"
                onClick={() => onContactCancel(booking)}
              >
                {t('contactToCancel')}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  )
}

function PastBookingList({ bookings }) {
  const { t, i18n } = useTranslation('history')
  if (bookings.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--kc-outline)] bg-[var(--kc-surface-low)]/50 px-6 py-12 text-center">
        <p className="font-display text-lg font-semibold text-[var(--kc-text)]">{t('emptyPastTitle')}</p>
        <p className="mt-2 text-sm text-[var(--kc-text-variant)]">{t('emptyPastBody')}</p>
      </div>
    )
  }

  return (
    <ul className="divide-y divide-[var(--kc-outline)] overflow-hidden rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)]">
      {bookings.map((booking) => (
        <li key={booking.id}>
          <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 gap-y-1">
                <p className="font-display text-base font-bold text-[var(--kc-text)] sm:text-lg">{booking.court ?? t('defaultCourt')}</p>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusStyles(booking.status)}`}
                >
                  {bookingStatusLabel(booking.status, t)}
                </span>
                {booking.paymentStatus ? (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${paymentBadgeStyles(booking.paymentStatus)}`}
                  >
                    {paymentStatusLabel(booking.paymentStatus, t)}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-[var(--kc-text-variant)]">
                <span className="text-[var(--kc-text)]">{booking.dateLabel}</span>
                <span className="mx-2 text-[var(--kc-outline)]" aria-hidden>
                  ·
                </span>
                <span>{booking.slotLabel}</span>
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[var(--kc-text-variant)]">{booking.id}</p>
            </div>
            <p className="shrink-0 font-display text-base font-semibold text-[var(--kc-primary)] sm:text-lg">
              {formatBhd(booking.totalAmount, i18n.language)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}

function TabButton({ active, label, count, onClick }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] transition sm:flex-none sm:px-6 ${
        active
          ? 'bg-[var(--kc-primary)] text-[var(--kc-on-primary,#1A1718)] shadow-[0_8px_24px_color-mix(in_srgb,var(--kc-primary)_35%,transparent)]'
          : 'border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text-variant)] hover:border-[var(--kc-primary)] hover:text-[var(--kc-text)]'
      }`}
    >
      <span>{label}</span>
      <span
        className={`rounded-full px-2 py-0.5 text-[10px] tabular-nums ${
          active ? 'bg-[color-mix(in_srgb,var(--kc-on-primary,#1A1718)_18%,transparent)]' : 'bg-[var(--kc-surface-high)]'
        }`}
      >
        {count}
      </span>
    </button>
  )
}

function BookingHistoryPage() {
  const { t, i18n } = useTranslation(['history', 'common'])
  const { bookingHistory: rawHistory, bookingHistoryLoading } = useAppData()
  const bookings = useMemo(
    () => (Array.isArray(rawHistory) ? rawHistory.map((row) => mapBookingRow(row, i18n.language)) : []),
    [rawHistory, i18n.language]
  )
  const [activeTab, setActiveTab] = useState(TABS.upcoming)
  const [contactTarget, setContactTarget] = useState(null)
  const [paymentLoadingId, setPaymentLoadingId] = useState(null)
  const [now, setNow] = useState(() => Date.now())

  const handleCompletePayment = async (booking) => {
    setPaymentLoadingId(booking.id)
    try {
      const raw = Array.isArray(rawHistory) ? rawHistory.find((row) => row.id === booking.id) : null
      const provider = raw?.payment?.provider ?? booking.paymentProvider
      if (provider === 'BENEFIT_PAY') {
        const result = await openBenefitPayCheckout(booking.id, `benefitpay-retry-${booking.id}`)
        if (result.outcome === 'success' || result.alreadyConfirmed) {
          window.location.reload()
        }
        return
      }
      const hostedProvider = isHostedRedirectProvider(provider) ? provider : 'BENEFIT_GATEWAY'
      const idempotencyPrefix = hostedProvider === 'EAZY_GATEWAY'
        ? 'eazy-retry'
        : hostedProvider === 'APPLE_PAY'
          ? 'apple-pay-retry'
          : 'benefit-retry'
      const redirect = await redirectToHostedPayment(hostedProvider, booking.id, `${idempotencyPrefix}-${booking.id}`)
      if (redirect.alreadyConfirmed) {
        window.location.reload()
        return
      }
      if (redirect.trackId) {
        const status = await waitForGatewayCheckout(redirect.trackId, {
          bookingId: redirect.bookingId ?? booking.id
        })
        if (status.outcome === 'success') {
          window.location.reload()
          return
        }
      }
    } catch {
      /* ignore */
    } finally {
      setPaymentLoadingId(null)
    }
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const { upcoming, past } = useMemo(() => {
    const u = []
    const p = []
    const at = new Date(now)
    for (const b of bookings) {
      const clubUpcoming = !hasClubSlotEnded(b.endIso, at)
      if (b.status === 'Confirmed' && clubUpcoming) u.push(b)
      else p.push(b)
    }
    u.sort((a, b) => a.startMs - b.startMs)
    p.sort((a, b) => b.startMs - a.startMs)
    return { upcoming: u, past: p }
  }, [bookings, now])

  useEffect(() => {
    if (activeTab === TABS.upcoming && upcoming.length === 0 && past.length > 0) {
      setActiveTab(TABS.past)
    }
  }, [activeTab, upcoming.length, past.length])

  return (
    <div className="py-10 sm:py-14">
      <SEO
        title={t('seoTitle')}
        description={t('seoDescription')}
        image={logoImage}
        noindex
      />

      <div className="section-shell space-y-8 sm:space-y-10">
        <header className="max-w-2xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[var(--kc-primary-soft)]">{t('eyebrow')}</p>
          <h1 className="mt-2 font-display text-3xl font-black uppercase tracking-tight text-[var(--kc-text)] sm:text-4xl">
            {t('title')}
          </h1>
          <p className="mt-3 text-sm text-[var(--kc-text-variant)] sm:text-base">
            {t('intro')}
          </p>
        </header>

        <div
          role="tablist"
          aria-label={t('ariaBookingCategories')}
          className="flex gap-2 rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface)]/60 p-1.5 sm:inline-flex sm:w-auto"
        >
          <TabButton
            active={activeTab === TABS.upcoming}
            label={t('tabUpcoming')}
            count={upcoming.length}
            onClick={() => setActiveTab(TABS.upcoming)}
          />
          <TabButton
            active={activeTab === TABS.past}
            label={t('tabPast')}
            count={past.length}
            onClick={() => setActiveTab(TABS.past)}
          />
        </div>

        {activeTab === TABS.upcoming ? (
          <section role="tabpanel" aria-labelledby="tab-upcoming" id="tabpanel-upcoming" className="space-y-5">
            <h2 id="tab-upcoming" className="sr-only">
              {t('srUpcoming')}
            </h2>
            {upcoming.length > 0 ? (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {upcoming.map((row) => (
                  <BookingCard
                    key={row.id}
                    booking={row}
                    now={now}
                    onContactCancel={setContactTarget}
                    onCompletePayment={handleCompletePayment}
                    paymentLoadingId={paymentLoadingId}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--kc-outline)] bg-[var(--kc-surface-low)]/50 px-6 py-12 text-center">
                <p className="font-display text-lg font-semibold text-[var(--kc-text)]">{t('emptyUpcomingTitle')}</p>
                <p className="mt-2 text-sm text-[var(--kc-text-variant)]">
                  {t('emptyUpcomingBody')}
                </p>
                <Link
                  to="/booking"
                  className="mt-6 inline-flex rounded-full bg-[var(--kc-primary)] px-6 py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-[var(--kc-on-primary,#1A1718)] transition hover:opacity-90"
                >
                  {t('bookACourt')}
                </Link>
              </div>
            )}
          </section>
        ) : (
          <section role="tabpanel" aria-labelledby="tab-past" id="tabpanel-past">
            <h2 id="tab-past" className="sr-only">
              {t('srPast')}
            </h2>
            <PastBookingList bookings={past} />
          </section>
        )}
      </div>

      {contactTarget ? (
        <>
          <button
            type="button"
            aria-label={t('common:closeDialog')}
            className="fixed inset-0 z-[70] bg-[#1A1718]/45 backdrop-blur-sm"
            onClick={() => setContactTarget(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="contact-cancel-title"
            className="fixed left-1/2 top-1/2 z-[80] w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] p-6 shadow-[0_30px_90px_rgba(0,0,0,0.65)]"
          >
            <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--kc-primary)]">{t('cancellationEyebrow')}</p>
            <h3 id="contact-cancel-title" className="font-display mt-2 text-xl font-bold uppercase text-[var(--kc-text)]">
              {t('contactClubTitle')}
            </h3>
            <p className="mt-2 text-sm text-[var(--kc-text-variant)]">
              {t('contactClubBody', { bookingId: contactTarget.id })}
            </p>
            <p className="mt-2 text-sm text-[var(--kc-text-variant)]">
              {t('contactClubDetails', {
                court: contactTarget.court ?? t('defaultCourt'),
                date: contactTarget.dateLabel,
                slot: contactTarget.slotLabel,
              })}
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <a
                href={CLUB_CONTACT.whatsapp.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex justify-center rounded-full bg-[var(--kc-primary)] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[var(--kc-on-primary,#1A1718)]"
              >
                {t('whatsappCall', { number: CLUB_CONTACT.whatsapp.display })}
              </a>
              <a
                href={`tel:${CLUB_CONTACT.landline.tel}`}
                className="inline-flex justify-center rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[var(--kc-text)]"
              >
                {t('callClub', { number: CLUB_CONTACT.landline.display })}
              </a>
              <button
                type="button"
                onClick={() => setContactTarget(null)}
                className="inline-flex justify-center rounded-full border border-[var(--kc-outline)] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[var(--kc-text-variant)]"
              >
                {t('common:close')}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}

export default BookingHistoryPage
