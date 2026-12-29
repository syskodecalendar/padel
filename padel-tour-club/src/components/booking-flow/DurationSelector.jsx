import { motion } from 'framer-motion'
import { useBooking } from '../../booking/context/BookingContext'

function DurationSelector() {
  const { durations, state, selectDuration } = useBooking()

  return (
    <div className="mt-4">
      <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-[var(--ptc-muted)]">Duration</p>
      <div className="flex flex-wrap gap-2">
        {durations.map((duration) => {
          const selected = state.duration.minutes === duration.minutes
          return (
            <motion.button
              key={duration.minutes}
              whileTap={{ scale: 0.98 }}
              whileHover={{ scale: 1.03 }}
              onClick={() => selectDuration(duration.minutes)}
              className={`rounded-full border px-4 py-2 text-xs font-bold ${
                selected
                  ? 'border-[var(--ptc-accent)] bg-[var(--ptc-accent)] text-white'
                  : 'border-[var(--ptc-border)] bg-white text-[var(--ptc-text)]'
              }`}
            >
              {duration.minutes} min
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}

export default DurationSelector
