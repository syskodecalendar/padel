import SectionTitle from '../shared/SectionTitle'
import GlassPanel from '../shared/GlassPanel'

const dates = [
  { day: 'Today', date: '24', state: 'Available', selected: true },
  { day: 'Mon', date: '25', state: 'Limited' },
  { day: 'Tue', date: '26', state: 'Full' },
  { day: 'Wed', date: '27', state: 'Peak' },
  { day: 'Thu', date: '28', state: 'Available' },
]

function DateSelectionSection() {
  return (
    <section>
      <div className="mb-5 flex items-end justify-between gap-4">
        <SectionTitle step="Step 01" title="Select" accent="Date" />
      </div>
      <div className="custom-scrollbar flex gap-3 overflow-x-auto pb-4">
        {dates.map((item) => (
          <GlassPanel
            key={item.date}
            className={`min-w-[120px] p-4 text-center ${
              item.selected ? 'border-lime-300/40 bg-lime-300/5' : ''
            }`}
          >
            <p className="text-[10px] uppercase tracking-[0.2em] text-white/60">{item.day}</p>
            <p className="font-display mt-1 text-2xl font-bold text-white">{item.date}</p>
            <p className="mt-2 text-[9px] uppercase tracking-[0.2em] text-white/50">{item.state}</p>
          </GlassPanel>
        ))}
      </div>
    </section>
  )
}

export default DateSelectionSection
