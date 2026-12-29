function KineticSplitSection({ title, body, image, reverse = false }) {
  return (
    <section className={`grid items-center gap-8 ${reverse ? 'md:grid-cols-[1.2fr_1fr]' : 'md:grid-cols-[1fr_1.2fr]'}`}>
      <div className={reverse ? 'md:order-2' : ''}>
        <h2 className="font-display text-4xl font-extrabold uppercase tracking-[-0.02em] text-[var(--kc-text)]">
          {title}
        </h2>
        <p className="font-body mt-4 text-[var(--kc-text-variant)]">{body}</p>
      </div>
      <div className={`${reverse ? 'md:order-1' : ''} overflow-hidden rounded-[1.5rem] border border-[var(--kc-outline)]`}>
        <img src={image} alt={title} className="h-full w-full object-cover" loading="lazy" />
      </div>
    </section>
  )
}

export default KineticSplitSection
