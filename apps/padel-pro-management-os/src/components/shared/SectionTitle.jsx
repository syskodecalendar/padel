function SectionTitle({ step, title, accent, className = '', accentClassName = '' }) {
  return (
    <div>
      {step ? (
        <span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--kc-secondary)]">
          {step}
        </span>
      ) : null}
      <h2 className={`font-display text-3xl font-bold uppercase tracking-tight text-[var(--kc-text)] sm:text-4xl ${className}`}>
        {title}{' '}
        {accent ? <span className={`text-[var(--kc-primary)] ${accentClassName}`}>{accent}</span> : null}
      </h2>
    </div>
  )
}

export default SectionTitle
