import GlassPanel from '../shared/GlassPanel'
import SectionTitle from '../shared/SectionTitle'

const addOns = [
  { name: 'Pro Racket Rental', description: 'Premium selection', price: '$5.00 / ea', qty: 2 },
  { name: 'Hydration Pack', description: 'Isotonic + mineral water', price: '$12.00', qty: 0 },
]

function AddOnsSection() {
  return (
    <section>
      <SectionTitle step="Enhance" title="Add" accent="Ons" />
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {addOns.map((item) => (
          <GlassPanel key={item.name} className="p-4">
            <p className="font-display text-sm font-bold uppercase text-white">{item.name}</p>
            <p className="text-xs text-white/50">{item.description}</p>
            <div className="mt-3 flex items-center justify-between">
              <p className="text-sm font-bold text-white">{item.price}</p>
              <p className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/70">
                Qty {item.qty}
              </p>
            </div>
          </GlassPanel>
        ))}
      </div>
    </section>
  )
}

export default AddOnsSection
