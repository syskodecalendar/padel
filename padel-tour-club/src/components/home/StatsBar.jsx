import { stats } from '../../data/home'
import Container from '../shared/Container'

function StatsBar() {
  return (
    <section className="relative z-30 -mt-8 pb-14 md:-mt-11">
      <Container className="max-w-4xl grid gap-3 rounded-xl bg-[var(--ptc-dark)] p-5 text-white shadow-2xl sm:grid-cols-2 md:grid-cols-4">
        {stats.map((item) => (
          <div key={item.label} className="p-2 text-center">
            <p className="font-display text-3xl font-bold">{item.value}</p>
            <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-300">{item.label}</p>
          </div>
        ))}
      </Container>
    </section>
  )
}

export default StatsBar
