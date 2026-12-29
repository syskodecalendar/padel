import { testimonials } from '../../data/home'
import Container from '../shared/Container'
import SectionHeading from '../shared/SectionHeading'

function TestimonialsSection() {
  return (
    <section className="py-16">
      <Container>
        <SectionHeading title="What Players Say" subtitle="TESTIMONIALS" />
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {testimonials.map((item) => (
            <article key={item.name} className="rounded-lg border border-[var(--ptc-border)] bg-white p-6">
              <p className="text-xs text-orange-500">★★★★★</p>
              <p className="mt-4 text-sm text-[var(--ptc-muted)]">{item.text}</p>
              <p className="mt-4 text-sm font-semibold">{item.name}</p>
            </article>
          ))}
        </div>
      </Container>
    </section>
  )
}

export default TestimonialsSection
