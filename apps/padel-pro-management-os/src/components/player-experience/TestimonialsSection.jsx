function TestimonialsSection() {
  const testimonials = [
    {
      name: 'Marcus Chen',
      role: 'Advanced Player',
      quote: 'Best courts in the city. Lighting and turf quality are tournament-ready.',
      avatar:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuD6a25CzKHBWxyuNeTIRyl6ack-s8edIevhX35dNnYlWsRuu9cZHlwMfaZF8WHUNksHApREh-YQ3Txn_x-pjKympdwEv6pL60z-OqYRa4wDWfQJIXhkq28K7OgD7MUWcRXWRfFlMvfi49gmWReJ_tuKPGQjknVtK0TcGjUg08MCHvze5FFk0gZLPmKGDTkuai2ZxPYxPT_gg8Y9rTh8-kbBRPEt55Q9QV7hZUW5IALJORx5tvfiRJfaLk7Vy2vBuzsrtzJB5d9VpQ',
    },
    {
      name: 'Sarah Miller',
      role: 'Club Regular',
      quote: 'Seamless booking, strong community, and events worth joining every week.',
      avatar:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuCk-VeQpMp_PYHu6YKFQvR-s4ZqPPrG0LqDGidu1VK8OKcfwYwoK0ffb6Hf7zSTq4wcVkLdetCM8nGVMNOCq2slcv0_EEbzAqldscwtz24w17kSkhmoiJ1-AR_nUTw3Mxt8L9YXwESTnVlwsQ2B74qDKE9Cq0VHaX6sF89cS1bZpjkbAwBBkruqCyWdTcsv601yV_mmwbXFcXzeZVBfaARJct6_ftGcqyiFDCrmx2vmHw9TVDYZodo58zzmCE9bipM19SRwdhfEsg',
    },
    {
      name: 'David Rossi',
      role: 'Tournament Winner',
      quote: 'The competitive level and operations are exactly what serious players need.',
      avatar:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuAJFhn6FLqv17TmCgt7zBcilxrAcE-49vwW-797Vb1WlecwXugJUpTpESsiPhk4Cfve5oj009mLEbv13y3_0i96zPQzYmD6x3t23uiQRUJKSIZRYGEy5Vt9GY01dEuZL_r33YGWD1hpGEPlowBlQ-gqmKdAaT0hGbyq75j3_MHJEB0NL62bNB9Aylto0d3JJ7CfeD8xtnSIvRaUKq3ioXne63VPfYxD1Qj7kjJ6qbUEiEJZHGTYTQLvUI1zvlZ1KuQpWCJFGRV1zA',
    },
  ]

  return (
    <section className="section-shell py-16 sm:py-24">
      <h2 className="font-display text-center text-3xl font-bold uppercase text-white sm:text-4xl">
        The Player Verdict
      </h2>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {testimonials.map((item) => (
          <article key={item.name} className="rounded-2xl border border-white/10 bg-[#090909] p-5">
            <div className="flex items-center gap-3">
              <img src={item.avatar} alt={item.name} className="h-10 w-10 rounded-full object-cover" />
              <div>
                <p className="font-display text-sm font-bold uppercase text-white">{item.name}</p>
                <p className="text-[10px] uppercase tracking-[0.2em] text-lime-300">{item.role}</p>
              </div>
            </div>
            <p className="mt-4 text-sm text-white/70">{item.quote}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

export default TestimonialsSection
