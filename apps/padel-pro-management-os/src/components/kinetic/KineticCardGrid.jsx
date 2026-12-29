function KineticCardGrid({ cards }) {
  return (
    <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => (
        <article key={card.title} className="kc-card overflow-hidden">
          <img src={card.image} alt={card.title} className="aspect-[4/3] w-full object-cover" loading="lazy" />
          <div className="p-4">
            <p className="font-display text-xl font-bold uppercase text-[var(--kc-text)]">{card.title}</p>
            <p className="font-body mt-2 text-sm text-[var(--kc-text-variant)]">{card.description}</p>
          </div>
        </article>
      ))}
    </section>
  )
}

export default KineticCardGrid
