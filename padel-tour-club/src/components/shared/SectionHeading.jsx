function SectionHeading({ title, subtitle, centered = true, className = '' }) {
  return (
    <div className={`${centered ? 'text-center' : ''} ${className}`}>
      <h2 className="font-display text-3xl font-semibold md:text-5xl">{title}</h2>
      {subtitle ? <p className="mt-3 text-[var(--ptc-muted)]">{subtitle}</p> : null}
    </div>
  )
}

export default SectionHeading
