import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useBooking } from '../../booking/context/BookingContext'
import SummaryDrawer from './SummaryDrawer'

function StickyBookingBar() {
  const { state, isReadyToBook } = useBooking()
  const [open, setOpen] = useState(false)

  const cells = useMemo(
    () => [
      ['Date', isReadyToBook ? (state.date?.dateLabel ?? '') : ''],
      ['Time', isReadyToBook ? (state.time?.label ?? '') : ''],
      ['Court', isReadyToBook ? (state.court?.name ?? '') : ''],
      ['Duration', isReadyToBook ? `${state.duration.minutes} min` : ''],
    ],
    [state, isReadyToBook],
  )

  return (
    <>
      <div className="sticky top-16 z-30 hidden border-y border-[var(--ptc-border)] bg-white/95 py-3 backdrop-blur md:block">
        <div className="section-shell flex items-center justify-between gap-3">
          <div className="flex gap-4">
            {cells.map(([label, value]) => (
              <div key={label} className="min-w-[130px] border-r border-[var(--ptc-border)] pr-4 last:border-r-0">
                <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--ptc-muted)]">{label}</p>
                <AnimatePresence mode="wait">
                  <motion.p
                    key={value}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className="text-sm font-bold text-[var(--ptc-text)]"
                  >
                    {value || '\u00A0'}
                  </motion.p>
                </AnimatePresence>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3">
            {isReadyToBook ? (
              <motion.p
                key={state.totalPrice}
                initial={{ opacity: 0.6, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="font-display text-xl font-bold text-[var(--ptc-text)]"
              >
                ${state.totalPrice.toFixed(2)}
              </motion.p>
            ) : (
              <p className="font-display text-xl font-bold text-[var(--ptc-muted)]">$ --</p>
            )}
            <button
              disabled={!isReadyToBook}
              className={`rounded-full px-6 py-3 text-xs font-bold uppercase tracking-[0.2em] ${
                isReadyToBook ? 'bg-[var(--ptc-accent)] text-white' : 'bg-zinc-200 text-zinc-500'
              }`}
            >
              Confirm Booking
            </button>
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-[var(--ptc-border)] bg-white/95 p-3 md:hidden">
        <div className="flex items-center justify-between gap-3">
          <button onClick={() => setOpen(true)} className="text-left">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--ptc-muted)]">Total Price</p>
            {isReadyToBook ? (
              <motion.p
                key={state.totalPrice}
                animate={{ scale: [1, 1.04, 1] }}
                className="font-display text-lg font-bold text-[var(--ptc-text)]"
              >
                ${state.totalPrice.toFixed(2)}
              </motion.p>
            ) : (
              <p className="font-display text-lg font-bold text-[var(--ptc-muted)]">$ --</p>
            )}
          </button>
          <button
            disabled={!isReadyToBook}
            className={`rounded-full px-5 py-3 text-xs font-bold uppercase tracking-[0.2em] ${
              isReadyToBook ? 'bg-[var(--ptc-accent)] text-white' : 'bg-zinc-200 text-zinc-500'
            }`}
          >
            Book Now
          </button>
        </div>
      </div>

      <SummaryDrawer open={open} onClose={() => setOpen(false)}>
        <div className="space-y-3 pb-3">
          {cells.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between border-b border-[var(--ptc-border)] pb-2">
              <span className="text-xs uppercase tracking-[0.15em] text-[var(--ptc-muted)]">{label}</span>
              <span className="text-sm font-semibold text-[var(--ptc-text)]">{value || '\u00A0'}</span>
            </div>
          ))}
          <div className="flex items-center justify-between pt-2">
            <span className="font-display text-sm uppercase text-[var(--ptc-text)]">Total</span>
            <span className="font-display text-xl font-bold text-[var(--ptc-accent)]">
              {isReadyToBook ? `$${state.totalPrice.toFixed(2)}` : '$ --'}
            </span>
          </div>
        </div>
      </SummaryDrawer>
    </>
  )
}

export default StickyBookingBar
