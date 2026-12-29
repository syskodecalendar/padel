import { motion } from 'framer-motion'
import { memo, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBooking } from '../../booking/context/BookingContext'
import type { Court } from '../../booking/types'
import CourtImageCarousel from './CourtImageCarousel'
import OfferHintBadge from './OfferHintBadge'

const CourtCardGrid = memo(function CourtCardGrid() {
  const { t } = useTranslation('booking')
  const {
    courts,
    state,
    selectCourt,
    setPrivacyCurtainsRequested,
    stepLoading,
    stepError,
    courtIdsWithOffer,
  } = useBooking()
  const courtsWithOffer = useMemo(() => new Set(courtIdsWithOffer), [courtIdsWithOffer])
  const [mobileIndex, setMobileIndex] = useState(0)
  const selectedIndex = useMemo(
    () => courts.findIndex((court) => court.id === state.court?.id),
    [courts, state.court],
  )

  if (stepLoading) {
    return <p className="mt-4 text-sm text-[var(--kc-text-variant)]">{t('loadingCourts')}</p>
  }

  if (stepError) {
    return <p className="mt-4 text-sm text-red-500" role="alert">{stepError}</p>
  }

  if (courts.length === 0) {
    return <p className="mt-4 text-sm text-[var(--kc-text-variant)]">{t('noCourtsMatch')}</p>
  }

  const activeMobileIndex = selectedIndex >= 0 ? selectedIndex : mobileIndex
  const activeCourt = courts[activeMobileIndex]
  const canGoPrev = activeMobileIndex > 0
  const canGoNext = activeMobileIndex < courts.length - 1
  const renderCourtOfferBadge = (courtId: string) =>
    courtsWithOffer.has(courtId) ? (
      <motion.div className="pointer-events-none absolute right-2 top-2 z-20">
        <OfferHintBadge />
      </motion.div>
    ) : null

  const goPrev = () => {
    if (!canGoPrev) return
    setMobileIndex((prev) => prev - 1)
  }

  const goNext = () => {
    if (!canGoNext) return
    setMobileIndex((prev) => prev + 1)
  }

  const curtainsCheckedFor = (court: Court) =>
    state.court?.id === court.id && state.privacyCurtainsRequested

  const renderPrivacyCurtainsControl = (court: Court) => {
    if (!court.privacyCurtainsAvailable) return null
    const checked = curtainsCheckedFor(court)
    return (
      <label
        className="mt-2 flex items-start gap-2 rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-2.5 py-2"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-[var(--kc-primary)]"
          checked={checked}
          onChange={(event) => {
            selectCourt(court.id)
            setPrivacyCurtainsRequested(event.target.checked)
          }}
        />
        <span className="min-w-0">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--kc-text)]">
            {t('privacyCurtainsLabel')}
          </span>
          <span className="block text-[10px] text-[var(--kc-text-variant)]">{t('privacyCurtainsFree')}</span>
        </span>
      </label>
    )
  }

  return (
    <div>
      <p className="mb-3 text-[10px] uppercase tracking-[0.25em] text-[var(--kc-primary)]">{t('step04')}</p>
      <h2 className="font-display text-2xl font-bold uppercase text-[var(--kc-text)] sm:text-3xl">{t('selectCourt')}</h2>
      <div className="mt-5 flex items-center justify-between gap-3 md:hidden">
        <button
          type="button"
          onClick={goPrev}
          disabled={!canGoPrev}
          className={`h-10 w-10 rounded-full border text-lg ${
            canGoPrev
              ? 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text)]'
              : 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text-variant)]/50'
          }`}
          aria-label={t('ariaPreviousCourt')}
        >
          &#8592;
        </button>
        <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
          {t('pagination', { current: activeMobileIndex + 1, total: courts.length })}
        </p>
        <button
          type="button"
          onClick={goNext}
          disabled={!canGoNext}
          className={`h-10 w-10 rounded-full border text-lg ${
            canGoNext
              ? 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text)]'
              : 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text-variant)]/50'
          }`}
          aria-label={t('ariaNextCourt')}
        >
          &#8594;
        </button>
      </div>

      <div className="mt-4 md:hidden">
        <motion.button
          key={activeCourt.id}
          onClick={() => selectCourt(activeCourt.id)}
          whileTap={{ scale: 0.99 }}
          className={`w-full overflow-hidden rounded-2xl border text-left transition ${
            state.court?.id === activeCourt.id
              ? 'border-[var(--kc-primary)] shadow-[0_0_22px_rgba(250,189,0,0.28)]'
              : courtsWithOffer.has(activeCourt.id)
                ? 'border-[color-mix(in_srgb,var(--kc-primary)_55%,var(--kc-outline))] ring-1 ring-[color-mix(in_srgb,var(--kc-primary)_35%,transparent)]'
                : 'border-[var(--kc-outline)]'
          }`}
        >
          <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--kc-surface-high)]">
            <CourtImageCarousel
              key={activeCourt.id}
              images={activeCourt.images}
              alt={activeCourt.name}
              className="absolute inset-0 h-full w-full"
            />
            {renderCourtOfferBadge(activeCourt.id)}
          </div>
          <div className="bg-[var(--kc-surface-low)] p-4">
            <p className="font-display text-lg font-bold uppercase text-[var(--kc-text)]">{activeCourt.name}</p>
            {renderPrivacyCurtainsControl(activeCourt)}
            <p className="mt-3 text-xs text-[var(--kc-text-variant)]">{t('surfaceValue', { surface: activeCourt.surface })}</p>
            <p className="text-xs text-[var(--kc-text-variant)]">{t('lightingValue', { lighting: activeCourt.lighting })}</p>
          </div>
        </motion.button>
      </div>

      <div className="mt-5 hidden md:block">
        <div className="grid grid-cols-2 items-stretch gap-3 lg:grid-cols-3 xl:grid-cols-4">
          {courts.map((court) => {
            const selected = state.court?.id === court.id
            const hasOffer = courtsWithOffer.has(court.id)
            return (
              <motion.button
                key={court.id}
                onClick={() => selectCourt(court.id)}
                whileTap={{ scale: 0.99 }}
                whileHover={{ y: -2 }}
                className={`flex h-full flex-col overflow-hidden rounded-2xl border text-left transition ${
                  selected
                    ? 'border-[var(--kc-primary)] shadow-[0_0_22px_rgba(250,189,0,0.28)]'
                    : hasOffer
                      ? 'border-[color-mix(in_srgb,var(--kc-primary)_55%,var(--kc-outline))] ring-1 ring-[color-mix(in_srgb,var(--kc-primary)_35%,transparent)] hover:border-[var(--kc-primary)]'
                      : 'border-[var(--kc-outline)] hover:border-[var(--kc-primary)]'
                }`}
              >
                <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-[var(--kc-surface-high)]">
                  <CourtImageCarousel
                    key={court.id}
                    images={court.images}
                    alt={court.name}
                    className="absolute inset-0 h-full w-full"
                  />
                  {renderCourtOfferBadge(court.id)}
                </div>
                <div className="flex flex-1 flex-col bg-[var(--kc-surface-low)] p-3">
                  <p className="font-display text-base font-bold uppercase leading-tight text-[var(--kc-text)] line-clamp-2">
                    {court.name}
                  </p>
                  {renderPrivacyCurtainsControl(court)}
                  <div className="mt-auto space-y-0.5 pt-2">
                    <p className="text-[11px] leading-snug text-[var(--kc-text-variant)] line-clamp-2">
                      {t('surfaceValue', { surface: court.surface })}
                    </p>
                    <p className="text-[11px] leading-snug text-[var(--kc-text-variant)] line-clamp-1">
                      {t('lightingValue', { lighting: court.lighting })}
                    </p>
                  </div>
                </div>
              </motion.button>
            )
          })}
        </div>
      </div>
    </div>
  )
})

export default CourtCardGrid
