import { memo, useState } from 'react'
import { motion } from 'framer-motion'
import { useBooking } from '../../booking/context/BookingContext'

const CourtCardGrid = memo(function CourtCardGrid() {
  const { courts, state, selectCourt } = useBooking()
  const [mobileIndex, setMobileIndex] = useState(0)
  const selectedIndex = courts.findIndex((court) => court.id === state.court?.id)
  const activeIndex = selectedIndex >= 0 ? selectedIndex : mobileIndex
  const currentCourt = courts[activeIndex]
  const goPrev = () => setMobileIndex(activeIndex === 0 ? courts.length - 1 : activeIndex - 1)
  const goNext = () => setMobileIndex(activeIndex === courts.length - 1 ? 0 : activeIndex + 1)

  return (
    <div>
      <p className="mb-3 text-[10px] uppercase tracking-[0.25em] text-[var(--ptc-accent)]">Step 04</p>
      <h2 className="font-display text-2xl font-bold text-[var(--ptc-text)] sm:text-3xl">Select Court</h2>

      <div className="mt-5 md:hidden">
        <div className="mb-2 flex items-center justify-between">
          <button
            onClick={goPrev}
            className="rounded-full border border-[var(--ptc-border)] bg-white px-3 py-1 text-lg leading-none text-[var(--ptc-text)]"
            aria-label="Previous court"
          >
            ‹
          </button>
          <p className="text-xs text-[var(--ptc-muted)]">
            {activeIndex + 1} / {courts.length}
          </p>
          <button
            onClick={goNext}
            className="rounded-full border border-[var(--ptc-border)] bg-white px-3 py-1 text-lg leading-none text-[var(--ptc-text)]"
            aria-label="Next court"
          >
            ›
          </button>
        </div>

        {currentCourt ? (
          <motion.button
            key={currentCourt.id}
            onClick={() => selectCourt(currentCourt.id)}
            whileTap={{ scale: 0.99 }}
            whileHover={{ y: -2 }}
            className={`w-full overflow-hidden rounded-xl border text-left transition ${
              state.court?.id === currentCourt.id
                ? 'border-[var(--ptc-accent)] shadow-[0_0_22px_rgba(239,139,51,0.24)]'
                : 'border-[var(--ptc-border)] hover:border-[var(--ptc-accent)]'
            }`}
          >
            <div className="aspect-[4/3] overflow-hidden">
              <img
                src={currentCourt.image}
                alt={currentCourt.name}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
              />
            </div>
            <div className="bg-white p-4">
              <p className="font-display text-lg font-bold text-[var(--ptc-text)]">{currentCourt.name}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {currentCourt.tags.map((tag) => (
                  <span
                    key={`${currentCourt.id}-${tag}`}
                    className="rounded-full border border-[var(--ptc-border)] px-2 py-1 text-[10px] uppercase tracking-[0.15em] text-[var(--ptc-muted)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-xs text-[var(--ptc-muted)]">Surface: {currentCourt.surface}</p>
              <p className="text-xs text-[var(--ptc-muted)]">Lighting: {currentCourt.lighting}</p>
            </div>
          </motion.button>
        ) : null}
      </div>

      <div className="mt-5 hidden overflow-x-auto pb-3 md:block">
        <div className="grid min-w-[920px] grid-cols-3 gap-4">
          {courts.map((court) => {
            const selected = state.court?.id === court.id
            return (
              <motion.button
                key={court.id}
                onClick={() => selectCourt(court.id)}
                whileTap={{ scale: 0.99 }}
                whileHover={{ y: -2 }}
                className={`overflow-hidden rounded-xl border text-left transition ${
                  selected
                    ? 'border-[var(--ptc-accent)] shadow-[0_0_22px_rgba(239,139,51,0.24)]'
                    : 'border-[var(--ptc-border)] hover:border-[var(--ptc-accent)]'
                }`}
              >
                <div className="aspect-[4/3] overflow-hidden">
                  <img
                    src={court.image}
                    alt={court.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                  />
                </div>
                <div className="bg-white p-4">
                  <p className="font-display text-lg font-bold text-[var(--ptc-text)]">{court.name}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {court.tags.map((tag) => (
                      <span
                        key={`${court.id}-${tag}`}
                        className="rounded-full border border-[var(--ptc-border)] px-2 py-1 text-[10px] uppercase tracking-[0.15em] text-[var(--ptc-muted)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-[var(--ptc-muted)]">Surface: {court.surface}</p>
                  <p className="text-xs text-[var(--ptc-muted)]">Lighting: {court.lighting}</p>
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
