import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useBooking } from '../../booking/context/BookingContext'
import AddOnSelector from './AddOnSelector'
import AnimatedSectionWrapper from './AnimatedSectionWrapper'
import CourtCardGrid from './CourtCardGrid'
import DateSelector from './DateSelector'
import StickyBookingBar from './StickyBookingBar'
import TimeSlotGrid from './TimeSlotGrid'

function BookingContainer() {
  const { bookingStatus, confirmBooking, isReadyToBook, state } = useBooking()
  const [showPaymentModal, setShowPaymentModal] = useState(false)

  const unlocks = useMemo(
    () => ({
      showSlots: Boolean(state.date),
      showCourt: Boolean(state.date && state.time),
      showAddons: Boolean(state.date && state.time && state.court),
    }),
    [state],
  )

  const handleConfirm = async () => {
    const ok = await confirmBooking()
    if (ok) setShowPaymentModal(true)
  }

  return (
    <>
      <StickyBookingBar />
      <div className="section-shell space-y-10 py-8 pb-24 sm:space-y-14 sm:py-12 sm:pb-28">
        <AnimatedSectionWrapper visible>
          <DateSelector />
        </AnimatedSectionWrapper>
        <AnimatedSectionWrapper visible={unlocks.showSlots}>
          <TimeSlotGrid />
        </AnimatedSectionWrapper>
        <AnimatedSectionWrapper visible={unlocks.showCourt}>
          <CourtCardGrid />
        </AnimatedSectionWrapper>
        <AnimatedSectionWrapper visible={unlocks.showAddons}>
          <AddOnSelector />
        </AnimatedSectionWrapper>
        <AnimatedSectionWrapper visible>
          <div className="rounded-2xl border border-[var(--ptc-border)] bg-white p-4">
            <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--ptc-accent)]">Step 06</p>
            <h3 className="font-display mt-1 text-2xl font-bold text-[var(--ptc-text)]">
              Proceed to payment gateway
            </h3>
            <p className="mt-2 text-sm text-[var(--ptc-muted)]">
              {isReadyToBook
                ? 'Booking details are complete. Continue to payment gateway.'
                : 'Complete court, date, and slot to continue to payment gateway.'}
            </p>
            <button
              disabled={!isReadyToBook}
              onClick={handleConfirm}
              className={`mt-4 rounded-full px-6 py-3 text-xs font-bold uppercase tracking-[0.22em] transition ${
                isReadyToBook
                  ? 'bg-[var(--ptc-accent)] text-white shadow-[0_0_20px_rgba(239,139,51,0.3)] hover:brightness-105'
                  : 'bg-zinc-200 text-zinc-500'
              }`}
            >
              {bookingStatus.loading ? 'Processing...' : 'Confirm Payment'}
            </button>
            {bookingStatus.error ? <p className="mt-2 text-xs text-red-600">{bookingStatus.error}</p> : null}
          </div>
        </AnimatedSectionWrapper>
      </div>

      <AnimatePresence>
        {showPaymentModal ? (
          <>
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowPaymentModal(false)}
              className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="fixed left-1/2 top-1/2 z-[80] w-[min(92vw,540px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-[var(--ptc-border)] bg-white p-6 shadow-[0_30px_90px_rgba(0,0,0,0.65)]"
            >
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--ptc-accent-soft)] text-[var(--ptc-accent)]">
                ✓
              </div>
              <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--ptc-accent)]">Payment status</p>
              <h3 className="font-display mt-2 text-2xl font-bold text-[var(--ptc-text)]">Payment Confirmed</h3>
              <p className="mt-2 text-sm text-[var(--ptc-muted)]">
                Your booking has been successfully secured. A confirmation has been sent with all
                match details.
              </p>

              <div className="mt-5 space-y-2 rounded-2xl border border-[var(--ptc-border)] bg-zinc-50 p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--ptc-muted)]">Court</span>
                  <span className="font-semibold text-[var(--ptc-text)]">{state.court?.name ?? '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ptc-muted)]">Date</span>
                  <span className="font-semibold text-[var(--ptc-text)]">{state.date?.dateLabel ?? '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ptc-muted)]">Slot</span>
                  <span className="font-semibold text-[var(--ptc-text)]">{state.time?.label ?? '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ptc-muted)]">Duration</span>
                  <span className="font-semibold text-[var(--ptc-text)]">{state.duration.minutes} min</span>
                </div>
                <div className="flex justify-between border-t border-[var(--ptc-border)] pt-2">
                  <span className="font-display text-[var(--ptc-text)]">Total Paid</span>
                  <span className="font-display text-[var(--ptc-accent)]">${state.totalPrice.toFixed(2)}</span>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  onClick={() => setShowPaymentModal(false)}
                  className="rounded-full bg-[var(--ptc-accent)] px-5 py-2 text-xs font-bold uppercase tracking-[0.2em] text-white"
                >
                  Done
                </button>
                <button
                  onClick={() => setShowPaymentModal(false)}
                  className="rounded-full border border-[var(--ptc-border)] bg-zinc-100 px-5 py-2 text-xs font-bold uppercase tracking-[0.2em] text-[var(--ptc-text)]"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>
    </>
  )
}

export default BookingContainer
