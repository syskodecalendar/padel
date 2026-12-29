import { motion } from 'framer-motion'

function KineticHero({ eyebrow, title, subtitle, image, primaryCta, secondaryCta }) {
  return (
    <section className="relative overflow-hidden rounded-[2rem] border border-[var(--kc-outline)]">
      <img src={image} alt={title} className="absolute inset-0 h-full w-full object-cover opacity-35" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#101415] via-[#101415]/85 to-[#101415]/40" />
      <div className="relative px-6 py-16 sm:px-10 sm:py-24">
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="kc-chip inline-block px-3 py-1 text-[11px] uppercase tracking-[0.2em]">
          {eyebrow}
        </motion.p>
        <h1 className="font-display mt-4 max-w-4xl text-5xl font-black uppercase leading-[0.95] tracking-[-0.04em] text-[var(--kc-text)] sm:text-7xl">
          {title}
        </h1>
        <p className="font-body mt-5 max-w-2xl text-base text-[var(--kc-text-variant)]">{subtitle}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button className="rounded-full bg-[var(--kc-primary)] px-6 py-3 text-sm font-bold uppercase tracking-[0.14em] text-[#261a00] transition hover:scale-[1.03]">
            {primaryCta}
          </button>
          <button className="rounded-full border-2 border-[var(--kc-primary)] bg-transparent px-6 py-3 text-sm font-bold uppercase tracking-[0.14em] text-[var(--kc-primary-soft)]">
            {secondaryCta}
          </button>
        </div>
      </div>
    </section>
  )
}

export default KineticHero
