function Badge({ variant = 'available', children }) {
  const variants = {
    available: 'bg-green-100 text-green-700',
    booked: 'bg-zinc-200 text-zinc-700',
    maintenance: 'bg-orange-100 text-orange-700',
    popular: 'bg-orange-100 text-orange-700',
    'best-value': 'bg-green-100 text-green-700',
  }

  return (
    <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] ${variants[variant]}`}>
      {children}
    </span>
  )
}

export default Badge
