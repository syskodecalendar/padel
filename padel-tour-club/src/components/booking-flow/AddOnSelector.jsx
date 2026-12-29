import { motion } from 'framer-motion'
import { ADDONS } from '../../booking/data'
import { useBooking } from '../../booking/context/BookingContext'

function AddOnSelector() {
  const { state, toggleAddon, updateAddonQty } = useBooking()

  return (
    <div>
      <div className="mb-3">
        <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--ptc-accent)]">Step 05 (Optional)</p>
        <h2 className="font-display text-2xl font-bold text-[var(--ptc-text)] sm:text-3xl">
          Select required racket quantity
        </h2>
      </div>

      <motion.div initial={false} className="flex flex-wrap gap-2">
        {ADDONS.map((addon) => {
          const qty = state.addons[addon.id]
          const selected = qty > 0
          return (
            <div key={addon.id} className="rounded-2xl border border-[var(--ptc-border)] bg-white p-2">
              <button
                onClick={() => toggleAddon(addon.id)}
                className={`rounded-full px-3 py-2 text-xs font-bold ${
                  selected ? 'bg-[var(--ptc-accent)] text-white' : 'bg-transparent text-[var(--ptc-text)]'
                }`}
              >
                + {addon.label}
              </button>
              {selected ? (
                <div className="mt-2 flex items-center gap-2">
                  <button
                    onClick={() => updateAddonQty(addon.id, -1)}
                    className="h-7 w-7 rounded-full border border-[var(--ptc-border)] text-[var(--ptc-text)]"
                  >
                    -
                  </button>
                  <span className="w-8 text-center text-sm text-[var(--ptc-text)]">{qty}</span>
                  <button
                    onClick={() => updateAddonQty(addon.id, 1)}
                    className="h-7 w-7 rounded-full border border-[var(--ptc-border)] text-[var(--ptc-text)]"
                  >
                    +
                  </button>
                </div>
              ) : null}
            </div>
          )
        })}
      </motion.div>
    </div>
  )
}

export default AddOnSelector
