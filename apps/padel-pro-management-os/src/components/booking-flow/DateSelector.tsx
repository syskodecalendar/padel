import { motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBooking } from '../../booking/context/BookingContext'

function DateSelector() {
  const { t } = useTranslation('booking')
  const { dates, state, selectDate } = useBooking()
  const [mobileIndex, setMobileIndex] = useState(0)
  const desktopListRef = useRef<HTMLDivElement | null>(null)

  const selectedIndex = useMemo(() => dates.findIndex((date) => date.id === state.date?.id), [dates, state.date])
  const activeMobileIndex = selectedIndex >= 0 ? selectedIndex : mobileIndex
  const activeDate = dates[activeMobileIndex]
  const canGoPrev = activeMobileIndex > 0
  const canGoNext = activeMobileIndex < dates.length - 1

  const goPrev = () => {
    if (!canGoPrev) return
    setMobileIndex((prev) => prev - 1)
    selectDate(dates[activeMobileIndex - 1].id)
  }

  const goNext = () => {
    if (!canGoNext) return
    setMobileIndex((prev) => prev + 1)
    selectDate(dates[activeMobileIndex + 1].id)
  }

  useEffect(() => {
    const selectedId = state.date?.id
    if (!selectedId || !desktopListRef.current) return
    const selectedButton = desktopListRef.current.querySelector<HTMLButtonElement>(`[data-date-id="${selectedId}"]`)
    selectedButton?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [state.date?.id])

  return (
    <div>
      <p className="mb-3 text-[10px] uppercase tracking-[0.25em] text-[var(--kc-primary)]">{t('step01')}</p>
      <h2 className="font-display text-2xl font-bold uppercase text-[var(--kc-text)] sm:text-3xl">{t('selectDate')}</h2>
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
          aria-label={t('ariaPreviousDate')}
        >
          &#8592;
        </button>
        <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
          {t('pagination', { current: activeMobileIndex + 1, total: dates.length })}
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
          aria-label={t('ariaNextDate')}
        >
          &#8594;
        </button>
      </div>

      <div className="mt-4 md:hidden">
        <motion.button
          key={activeDate.id}
          whileTap={{ scale: 0.98 }}
          onClick={() => selectDate(activeDate.id)}
          className={`w-full rounded-2xl border p-3 text-left ${
            state.date?.id === activeDate.id
              ? 'border-[var(--kc-primary)] bg-[color-mix(in_srgb,var(--kc-primary)_12%,transparent)]'
              : 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)]'
          }`}
        >
          <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">{activeDate.dayName}</p>
          <p className="mt-1 font-display text-sm font-bold text-[var(--kc-text)]">{activeDate.dateLabel}</p>
          <div className="mt-3 h-1.5 w-full rounded bg-[var(--kc-surface-high)]">
            <div
              className={`h-1.5 rounded ${activeDate.capacity > 0.75 ? 'bg-[var(--kc-primary)]' : activeDate.capacity > 0.4 ? 'bg-[#264191]' : 'bg-[var(--kc-surface-highest)]'}`}
              style={{ width: `${activeDate.capacity * 100}%` }}
            />
          </div>
        </motion.button>
      </div>

      <div className="mt-5 hidden items-center justify-between gap-3 md:flex">
        <button
          type="button"
          onClick={goPrev}
          disabled={!canGoPrev}
          className={`h-10 w-10 shrink-0 rounded-full border text-lg ${
            canGoPrev
              ? 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text)]'
              : 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text-variant)]/50'
          }`}
          aria-label={t('ariaPreviousDate')}
        >
          &#8592;
        </button>
        <div ref={desktopListRef} className="custom-scrollbar flex flex-1 gap-3 overflow-x-auto pb-3">
          {dates.map((date) => {
            const selected = state.date?.id === date.id
            return (
              <motion.button
                key={date.id}
                whileTap={{ scale: 0.98 }}
                whileHover={{ scale: 1.02 }}
                onClick={() => selectDate(date.id)}
                data-date-id={date.id}
                className={`min-w-[122px] rounded-2xl border p-3 text-left ${
                  selected
                    ? 'border-[var(--kc-primary)] bg-[color-mix(in_srgb,var(--kc-primary)_12%,transparent)]'
                    : 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)]'
                }`}
              >
                <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">{date.dayName}</p>
                <p className="mt-1 font-display text-sm font-bold text-[var(--kc-text)]">{date.dateLabel}</p>
                <div className="mt-3 h-1.5 w-full rounded bg-[var(--kc-surface-high)]">
                  <div
                    className={`h-1.5 rounded ${date.capacity > 0.75 ? 'bg-[var(--kc-primary)]' : date.capacity > 0.4 ? 'bg-[#264191]' : 'bg-[var(--kc-surface-highest)]'}`}
                    style={{ width: `${date.capacity * 100}%` }}
                  />
                </div>
              </motion.button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={goNext}
          disabled={!canGoNext}
          className={`h-10 w-10 shrink-0 rounded-full border text-lg ${
            canGoNext
              ? 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text)]'
              : 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text-variant)]/50'
          }`}
          aria-label={t('ariaNextDate')}
        >
          &#8594;
        </button>
      </div>
    </div>
  )
}

export default DateSelector
