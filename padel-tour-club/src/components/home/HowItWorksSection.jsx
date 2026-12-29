import { steps } from '../../data/home'
import Container from '../shared/Container'
import SectionHeading from '../shared/SectionHeading'

function HowItWorksSection() {
  return (
    <section className="py-16">
      <Container>
        <SectionHeading title="How It Works" subtitle="OUR PROCESS" />
        <div className="mx-auto mt-8 grid max-w-4xl gap-4 md:grid-cols-3">
          {steps.map((step, index) => (
            <article key={step.title} className="rounded-lg border border-[var(--ptc-border)] bg-white p-6 text-center">
              <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-[var(--ptc-accent-soft)] text-[var(--ptc-accent)]">
                {index + 1}
              </div>
              <h3 className="mt-3 text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 text-xs text-[var(--ptc-muted)]">{step.description}</p>
            </article>
          ))}
        </div>
      </Container>
    </section>
  )
}

export default HowItWorksSection
