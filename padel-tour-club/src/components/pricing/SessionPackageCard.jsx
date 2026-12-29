import Badge from '../shared/Badge'
import Button from '../shared/Button'

function SessionPackageCard({ pkg }) {
  return (
    <article className={`relative rounded-xl border bg-white p-5 ${pkg.badge ? 'border-[var(--ptc-success)]' : 'border-[var(--ptc-border)]'}`}>
      {pkg.badge ? (
        <div className="absolute -top-2 left-1/2 -translate-x-1/2">
          <Badge variant="best-value">Best Value</Badge>
        </div>
      ) : null}
      <h3 className="mt-2 text-2xl font-semibold">{pkg.name}</h3>
      <p className="mt-1 text-5xl font-bold">BD{pkg.price}</p>
      <p className="mt-1 text-xs text-[var(--ptc-muted)]">BD{pkg.oldPrice} per game · Valid {pkg.validFor}</p>
      <ul className="mt-4 space-y-2">
        {pkg.features.map((feature) => (
          <li key={feature} className="text-xs text-[var(--ptc-muted)]">◌ {feature}</li>
        ))}
      </ul>
      <Button variant="success" className="mt-6 w-full">
        Buy Package
      </Button>
    </article>
  )
}

export default SessionPackageCard
