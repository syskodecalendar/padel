import GlassPanel from '../shared/GlassPanel'
import PrimaryCTAButton from '../shared/buttons/PrimaryCTAButton'

function FinalSummarySection() {
  return (
    <section className="mx-auto max-w-2xl">
      <GlassPanel className="p-6 sm:p-8">
        <h3 className="font-display text-2xl font-bold uppercase tracking-tight text-white">Final Summary</h3>
        <div className="mt-5 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-white/50">Court Reservation (90m)</span>
            <span className="font-bold text-white">$35.00</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-white/50">Equipment Rental (x2)</span>
            <span className="font-bold text-white">$10.00</span>
          </div>
          <div className="flex justify-between border-t border-white/10 pt-3">
            <span className="font-display text-lg font-bold uppercase text-white">Total Due</span>
            <span className="font-display text-3xl font-bold text-lime-300">$45.00</span>
          </div>
        </div>
        <PrimaryCTAButton className="mt-6 w-full bg-lime-300 py-4 text-sm">
          Confirm Booking
        </PrimaryCTAButton>
      </GlassPanel>
    </section>
  )
}

export default FinalSummarySection
