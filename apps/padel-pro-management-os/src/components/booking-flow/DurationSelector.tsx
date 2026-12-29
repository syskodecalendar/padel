import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { useBooking } from '../../booking/context/BookingContext'

function DurationSelector() {
  const { t } = useTranslation(['booking', 'common'])
  const { durations, maxDurationMinutes, state, selectDuration, stepLoading, stepError } = useBooking()

  if (stepLoading) {
    return <p className="mt-4 text-sm text-[var(--kc-text-variant)]">{t('booking:loadingDurations')}</p>
  }

  if (stepError) {
    return <p className="mt-4 text-sm text-red-500" role="alert">{stepError}</p>
  }

  if (durations.length === 0) {
    return <p className="mt-4 text-sm text-[var(--kc-text-variant)]">{t('booking:noDurationsForTime')}</p>
  }

  return (
    <motion.div layout className="mt-4">
      <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
        {maxDurationMinutes > 0
          ? t('booking:durationUpTo', { minutes: maxDurationMinutes })
          : t('booking:durationLabel')}
      </p>
      <motion.div layout className="flex flex-wrap gap-2">
        {durations.map((duration) => {
          const selected = state.duration !== null && state.duration.minutes === duration.minutes
          return (
            <motion.button
              key={duration.minutes}
              type="button"
              whileTap={{ scale: 0.98 }}
              whileHover={{ scale: 1.03 }}
              onClick={() => selectDuration(duration.minutes)}
              className={`rounded-full border px-4 py-2 text-xs font-bold transition ${
                selected
                  ? 'border-[var(--kc-primary)] bg-[var(--kc-primary)] text-[var(--kc-text)] shadow-[0_0_18px_rgba(243,142,54,0.25)]'
                  : 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text)] hover:border-[var(--kc-primary)]'
              }`}
            >
              {t('common:minutesShort', { count: duration.minutes })}
            </motion.button>
          )
        })}
      </motion.div>
    </motion.div>
  )
}

export default DurationSelector
