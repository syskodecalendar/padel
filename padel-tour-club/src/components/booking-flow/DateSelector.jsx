import { motion } from 'framer-motion'
import { useState } from 'react'
import { useBooking } from '../../booking/context/BookingContext'

function DateSelector() {
  const { dates, state, selectDate } = useBooking()
  const [mobileIndex, setMobileIndex] = useState(0)
  const selectedIndex = dates.findIndex((date) => date.id === state.date?.id)
  const activeIndex = selectedIndex >= 0 ? selectedIndex : mobileIndex
  const currentDate = dates[activeIndex]
  const goPrev = () =>
    setMobileIndex(activeIndex === 0 ? dates.length - 1 : activeIndex - 1)
  const goNext = () =>
    setMobileIndex(activeIndex === dates.length - 1 ? 0 : activeIndex + 1)

  return (
    <div>
      <p className="mb-3 text-[10px] uppercase tracking-[0.25em] text-[var(--ptc-accent)]">Step 01</p>
      <h2 className="font-display text-2xl font-bold text-[var(--ptc-text)] sm:text-3xl">Select Date</h2>

      <div className="mt-5 md:hidden">
        <div className="mb-2 flex items-center justify-between">
          <button
            onClick={goPrev}
            className="rounded-full border border-[var(--ptc-border)] bg-white px-3 py-1 text-lg leading-none text-[var(--ptc-text)]"
            aria-label="Previous date"
          >
            ‹
          </button>
          <p className="text-xs text-[var(--ptc-muted)]">
            {activeIndex + 1} / {dates.length}
          </p>
          <button
            onClick={goNext}
            className="rounded-full border border-[var(--ptc-border)] bg-white px-3 py-1 text-lg leading-none text-[var(--ptc-text)]"
            aria-label="Next date"
          >
            ›
          </button>
        </div>
        {currentDate ? (
          <motion.button
            whileTap={{ scale: 0.98 }}
            whileHover={{ scale: 1.01 }}
            onClick={() => selectDate(currentDate.id)}
            className={`w-full rounded-xl border p-3 text-left ${
              state.date?.id === currentDate.id
                ? 'border-[var(--ptc-accent)] bg-[color-mix(in_srgb,var(--ptc-accent)_10%,white)]'
                : 'border-[var(--ptc-border)] bg-white'
            }`}
          >
            <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--ptc-muted)]">{currentDate.dayName}</p>
            <p className="mt-1 font-display text-sm font-bold text-[var(--ptc-text)]">{currentDate.dateLabel}</p>
            <div className="mt-3 h-1.5 w-full rounded bg-zinc-100">
              <div
                className={`h-1.5 rounded ${currentDate.capacity > 0.75 ? 'bg-[var(--ptc-accent)]' : currentDate.capacity > 0.4 ? 'bg-amber-500' : 'bg-zinc-300'}`}
                style={{ width: `${currentDate.capacity * 100}%` }}
              />
            </div>
          </motion.button>
        ) : null}
      </div>

      <div className="mt-5 hidden gap-3 overflow-x-auto pb-3 md:flex">
        {dates.map((date) => {
          const selected = state.date?.id === date.id
          return (
            <motion.button
              key={date.id}
              whileTap={{ scale: 0.98 }}
              whileHover={{ scale: 1.02 }}
              onClick={() => selectDate(date.id)}
              className={`min-w-[122px] rounded-xl border p-3 text-left ${
                selected
                  ? 'border-[var(--ptc-accent)] bg-[color-mix(in_srgb,var(--ptc-accent)_10%,white)]'
                  : 'border-[var(--ptc-border)] bg-white'
              }`}
            >
              <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--ptc-muted)]">{date.dayName}</p>
              <p className="mt-1 font-display text-sm font-bold text-[var(--ptc-text)]">{date.dateLabel}</p>
              <div className="mt-3 h-1.5 w-full rounded bg-zinc-100">
                <div
                  className={`h-1.5 rounded ${date.capacity > 0.75 ? 'bg-[var(--ptc-accent)]' : date.capacity > 0.4 ? 'bg-amber-500' : 'bg-zinc-300'}`}
                  style={{ width: `${date.capacity * 100}%` }}
                />
              </div>
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}

export default DateSelector
