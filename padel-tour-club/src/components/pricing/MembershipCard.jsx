import Badge from '../shared/Badge'
import Button from '../shared/Button'

function MembershipCard({ plan }) {
  return (
    <article className={`relative rounded-xl border bg-white p-5 ${plan.badge ? 'border-[var(--ptc-accent)]' : 'border-[var(--ptc-border)]'}`}>
      {plan.badge ? (
        <div className="absolute -top-2 left-1/2 -translate-x-1/2">
          <Badge variant="popular">Most Popular</Badge>
        </div>
      ) : null}
      <h3 className="mt-2 text-2xl font-semibold">{plan.name}</h3>
      <p className="mt-1 text-5xl font-bold">BD{plan.price}<span className="text-sm font-normal text-[var(--ptc-muted)]"> /month</span></p>
      <ul className="mt-4 space-y-2">
        {plan.features.map((feature) => (
          <li key={feature} className="text-xs text-[var(--ptc-muted)]">◌ {feature}</li>
        ))}
      </ul>
      <Button variant={plan.badge ? 'primary' : 'ghost'} className="mt-5 w-full">
        Subscribe Now
      </Button>
    </article>
  )
}

export default MembershipCard
