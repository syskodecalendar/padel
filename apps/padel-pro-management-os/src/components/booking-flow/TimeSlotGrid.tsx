import React, { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useBooking } from '../../booking/context/BookingContext'
import OfferHintBadge from './OfferHintBadge'

function TimeSlotGrid() {
  const { t } = useTranslation('booking')
  const { slots, state, selectTime, stepLoading, stepError, slotIdsWithOffer } = useBooking()
  const slotsWithOffer = useMemo(() => new Set(slotIdsWithOffer), [slotIdsWithOffer])
  const bookableSlots = state.date?.id ? slots : []

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--kc-primary)]">{t('step02')}</p>
          <h2 className="font-display text-2xl font-bold uppercase text-[var(--kc-text)] sm:text-3xl">
            {t('availableSlot')}
          </h2>
        </div>
      </div>

      {stepLoading ? (
        <p className="mb-2 text-xs text-[var(--kc-text-variant)]">{t('loadingSlots')}</p>
      ) : stepError ? (
        <p className="mb-2 text-sm text-red-500" role="alert">{stepError}</p>
      ) : bookableSlots.length === 0 ? (
        <p className="mb-2 text-xs text-[var(--kc-text-variant)]">{t('noSlotsForDate')}</p>
      ) : (
        <p className="mb-2 text-xs text-[var(--kc-text-variant)]">{t('chooseSlot')}</p>
      )}

      <div className="pb-3">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-2">
          {bookableSlots.map((slot) => {
            const selected = state.time?.id === slot.id
            const disabled = slot.state === 'unavailable'
            const hasOffer = slotsWithOffer.has(slot.id)
            return (
              <button
                key={slot.id}
                type="button"
                disabled={disabled}
                onClick={() => selectTime(slot.id)}
                className={`relative overflow-visible rounded-full border px-3 py-2 text-xs font-bold transition disabled:opacity-100 ${
                  selected && !disabled
                    ? 'border-[var(--kc-primary)] bg-[var(--kc-primary)] text-[var(--kc-text)] shadow-[0_0_18px_rgba(243,142,54,0.25)]'
                    : hasOffer
                      ? 'border-[color-mix(in_srgb,var(--kc-primary)_55%,var(--kc-outline))] bg-[color-mix(in_srgb,var(--kc-primary)_10%,var(--kc-surface-low))] text-[var(--kc-text)] ring-1 ring-[color-mix(in_srgb,var(--kc-primary)_40%,transparent)] hover:border-[var(--kc-primary)] active:scale-[0.98] enabled:hover:scale-[1.02]'
                      : 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text)] hover:border-[var(--kc-primary)] active:scale-[0.98] enabled:hover:scale-[1.02]'
                }`}
              >
                {hasOffer ? (
                  <span className="pointer-events-none absolute -right-1 -top-2 z-10">
                    <OfferHintBadge variant={selected && !disabled ? 'onPrimary' : 'default'} />
                  </span>
                ) : null}
                <span className="whitespace-nowrap">{slot.label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default TimeSlotGrid
