import GlassPanel from '../shared/GlassPanel'
import SectionTitle from '../shared/SectionTitle'

const steps = [
  'Select Time - real-time availability',
  'Instant Confirmation - no waiting',
  'Show Up and Play - digital access',
]

function BookingPromoSection() {
  return (
    <section className="section-shell py-16 sm:py-24">
      <div className="rounded-3xl border border-white/10 bg-[#090909] p-5 sm:p-10">
        <div className="grid items-start gap-10 lg:grid-cols-2">
          <div>
            <SectionTitle title="Reserve your dominance in" accent="seconds" />
            <div className="mt-6 space-y-3">
              {steps.map((step, index) => (
                <div key={step} className="flex gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 text-xs font-bold text-lime-300">
                    {index + 1}
                  </div>
                  <p className="text-sm text-white/80">{step}</p>
                </div>
              ))}
            </div>
          </div>
          <GlassPanel className="p-5 sm:p-6">
            <p className="font-display text-lg font-bold uppercase text-white">Court Booking</p>
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              {['17:00', '18:30', '20:00', '21:30'].map((slot) => (
                <button
                  key={slot}
                  className={`rounded-lg border px-3 py-2 text-left ${
                    slot === '20:00'
                      ? 'border-lime-300 bg-lime-300/10 text-white'
                      : 'border-white/15 bg-black/40 text-white/70'
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
            <button className="mt-5 w-full rounded-full bg-white py-3 text-xs font-bold uppercase tracking-[0.2em] text-black">
              Confirm Reservation
            </button>
          </GlassPanel>
        </div>
      </div>
    </section>
  )
}

export default BookingPromoSection
