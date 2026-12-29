import { useState } from 'react'
import { motion } from 'framer-motion'
import { useBooking } from '../../booking/context/BookingContext'
import DurationSelector from './DurationSelector'

function TimeSlotGrid() {
  const { slots, state, selectTime } = useBooking()
  const [hoveredPrice, setHoveredPrice] = useState(null)

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--ptc-accent)]">Step 02</p>
          <h2 className="font-display text-2xl font-bold text-[var(--ptc-text)] sm:text-3xl">Select Time Slot</h2>
        </div>
      </div>

      {hoveredPrice !== null && state.time ? (
        <p className="mb-2 text-xs text-[var(--ptc-muted)]">Price preview: ${hoveredPrice}</p>
      ) : (
        <p className="mb-2 text-xs text-[var(--ptc-muted)]">Choose an available slot to continue</p>
      )}

      <div className="pb-3">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-2">
          {slots.map((slot) => {
            const selected = state.time?.id === slot.id
            const disabled = slot.state === 'unavailable'
            return (
              <motion.button
                key={slot.id}
                disabled={disabled}
                onClick={() => selectTime(slot.id)}
                onMouseEnter={() => setHoveredPrice(slot.price)}
                onMouseLeave={() => setHoveredPrice(null)}
                whileTap={disabled ? undefined : { scale: 0.98 }}
                whileHover={disabled ? undefined : { scale: 1.03 }}
                className={`rounded-full border px-3 py-2 text-xs font-bold transition ${
                  disabled
                    ? 'cursor-not-allowed border-[var(--ptc-border)] bg-zinc-100 text-zinc-400'
                    : selected
                      ? 'border-[var(--ptc-accent)] bg-[var(--ptc-accent)] text-white shadow-[0_0_18px_rgba(239,139,51,0.3)]'
                      : slot.state === 'peak'
                        ? 'border-amber-500 bg-amber-50 text-amber-700'
                        : 'border-[var(--ptc-border)] bg-white text-[var(--ptc-text)] hover:border-[var(--ptc-accent)]'
                }`}
              >
                <span className="whitespace-nowrap">{slot.label}</span>
              </motion.button>
            )
          })}
        </div>
      </div>

      {state.time ? (
        <div className="mt-4">
          <p className="mb-2 text-[10px] uppercase tracking-[0.25em] text-[var(--ptc-accent)]">Step 03</p>
          <h3 className="font-display text-xl font-bold text-[var(--ptc-text)]">Select Duration</h3>
          <DurationSelector />
        </div>
      ) : null}
    </div>
  )
}

export default TimeSlotGrid
