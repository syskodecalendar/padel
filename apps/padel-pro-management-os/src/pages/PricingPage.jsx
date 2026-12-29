import PrimaryCTAButton from '../components/shared/buttons/PrimaryCTAButton'
import { sessionPackages } from '../data/pricing'
import { formatBhd } from '../utils/currency'
import { getBookingEntryPath } from '../utils/authReturnTo'

function PricingCard({ item }) {

  const badgeClass =
    'border-[color-mix(in_srgb,var(--kc-secondary)_40%,transparent)] bg-[color-mix(in_srgb,var(--kc-secondary)_18%,transparent)] text-[var(--kc-text)]'

  return (
    <article className="kc-card flex h-full flex-col p-6 sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-bold uppercase tracking-tight text-[var(--kc-text)]">{item.name}</h3>
          {'description' in item ? <p className="mt-2 text-sm text-[var(--kc-text-variant)]">{item.description}</p> : null}
        </div>
        {item.badge ? (
          <span className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] ${badgeClass}`}>
            {item.badge}
          </span>
        ) : null}
      </div>

      <div className="mt-6 flex items-end gap-2">
        <span className="font-display text-4xl font-black text-[var(--kc-primary)]">{formatBhd(item.price)}</span>
        <span className="pb-1 text-xs uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">/package</span>
      </div>

      <p className="mt-2 text-xs uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
        {formatBhd(item.perSession)} per session - valid for {item.validFor}
      </p>

      <ul className="mt-6 space-y-3 text-sm text-[var(--kc-text)]">
        {item.features.map((feature) => (
          <li key={feature} className="flex items-start gap-3">
            <span className="mt-1 h-2 w-2 rounded-full bg-[var(--kc-primary)]" aria-hidden="true" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <PrimaryCTAButton to={getBookingEntryPath()} className="mt-8 w-full justify-center text-center">
        Choose Plan
      </PrimaryCTAButton>
    </article>
  )
}

function PricingPage() {
  return (
    <div className="py-10 sm:py-14">
      <div className="section-shell space-y-8 sm:space-y-12">
        <section className="kc-card p-7 sm:p-10">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[var(--kc-primary-soft)]">Packages</p>
          <h1 className="mt-3 font-display text-4xl font-black uppercase tracking-tight text-[var(--kc-text)] sm:text-5xl">
            Session Packages For Every Level
          </h1>
          <p className="mt-4 max-w-3xl text-sm text-[var(--kc-text-variant)] sm:text-base">
            Choose a package that fits your weekly routine. Every option is crafted for premium court access and
            consistent game progression.
          </p>
        </section>

        <section className="space-y-5 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-[var(--kc-text)] sm:text-3xl">
              Session Packages
            </h2>
            <p className="mt-2 text-sm text-[var(--kc-text-variant)]">
              Bulk sessions that deliver stronger value for frequent players and small training groups.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {sessionPackages.map((pkg) => (
              <PricingCard key={pkg.name} item={pkg} />
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

export default PricingPage
