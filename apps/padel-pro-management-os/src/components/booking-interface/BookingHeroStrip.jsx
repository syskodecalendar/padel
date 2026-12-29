import SectionTitle from '../shared/SectionTitle'

function BookingHeroStrip({ image }) {
  return (
    <section className="relative overflow-hidden border-b border-[var(--kc-outline)]">
      <div className="absolute inset-0">
        <img src={image} alt="Booking hero strip" className="h-full w-full object-cover opacity-20" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-[var(--kc-surface)]/65 to-[var(--kc-surface)]" />
      <div className="section-shell relative py-12 text-center sm:py-16">
        <SectionTitle title="Book Your" accent="Game" className="text-[var(--kc-text)]" />
        <p className="mt-3 text-[11px] uppercase tracking-[0.25em] text-[var(--kc-text-variant)]">
          Professional Grade Arenas
        </p>
      </div>
    </section>
  )
}

export default BookingHeroStrip
