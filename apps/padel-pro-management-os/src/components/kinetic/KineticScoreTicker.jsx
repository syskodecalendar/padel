function KineticScoreTicker() {
  return (
    <section className="rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-sm text-[var(--kc-primary-soft)]">
        <span>LIVE SCOREBOARD</span>
        <span>COURT 1: 6 - 4</span>
        <span>COURT 2: 3 - 2</span>
        <span>NEXT MATCH: 18:30</span>
      </div>
    </section>
  )
}

export default KineticScoreTicker
