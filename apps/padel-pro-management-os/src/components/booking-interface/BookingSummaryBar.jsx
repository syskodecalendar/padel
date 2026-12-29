import PrimaryCTAButton from '../shared/buttons/PrimaryCTAButton'

function BookingSummaryBar() {
  const items = [
    ['Date', 'Oct 24, 2023'],
    ['Time', '18:00 - 19:30'],
    ['Court', 'Center Court'],
    ['Duration', '90 Min'],
  ]

  return (
    <section className="sticky top-16 z-40 border-y border-white/10 bg-black/90 py-4 backdrop-blur">
      <div className="section-shell flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="custom-scrollbar flex gap-5 overflow-x-auto pb-2 lg:pb-0">
          {items.map(([label, value]) => (
            <div key={label} className="min-w-[120px] border-r border-white/10 pr-5 last:border-r-0">
              <p className="text-[10px] uppercase tracking-[0.2em] text-white/40">{label}</p>
              <p className={`text-sm font-bold ${label === 'Court' ? 'text-lime-300' : 'text-white'}`}>
                {value}
              </p>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-[0.2em] text-white/40">Total Price</p>
            <p className="font-display text-xl font-bold text-white">$45.00</p>
          </div>
          <PrimaryCTAButton className="bg-lime-300 text-[10px]">Book Now</PrimaryCTAButton>
        </div>
      </div>
    </section>
  )
}

export default BookingSummaryBar
