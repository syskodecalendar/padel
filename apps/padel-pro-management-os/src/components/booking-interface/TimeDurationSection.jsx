import SectionTitle from '../shared/SectionTitle'
import GlassPanel from '../shared/GlassPanel'

const slots = ['08:00', '09:30', '11:00', '12:30', '14:00', '15:30', '17:00', '18:30', '20:00', '21:30']
const durations = ['60 Minutes', '90 Minutes', '120 Minutes']

function TimeDurationSection() {
  return (
    <section className="grid gap-8 lg:grid-cols-12">
      <div className="lg:col-span-8">
        <SectionTitle step="Step 02" title="Choose" accent="Time" />
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {slots.map((slot) => (
            <button
              key={slot}
              className={`rounded-full border px-3 py-2 text-xs font-bold ${
                slot === '18:30'
                  ? 'border-lime-300 bg-lime-300 text-black'
                  : 'border-white/15 bg-white/5 text-white/80'
              }`}
            >
              {slot}
            </button>
          ))}
        </div>
      </div>
      <div className="lg:col-span-4">
        <SectionTitle step="Refine" title="Select" accent="Duration" />
        <div className="mt-5 space-y-2">
          {durations.map((duration) => (
            <GlassPanel
              key={duration}
              className={`p-4 ${duration === '90 Minutes' ? 'border-lime-300/50 bg-lime-300/5' : ''}`}
            >
              <p className="text-sm font-bold text-white">{duration}</p>
            </GlassPanel>
          ))}
        </div>
      </div>
    </section>
  )
}

export default TimeDurationSection
