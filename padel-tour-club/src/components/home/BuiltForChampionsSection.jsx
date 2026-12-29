import { features } from '../../data/home'
import Container from '../shared/Container'
import SectionHeading from '../shared/SectionHeading'

function BuiltForChampionsSection() {
  return (
    <section className="bg-[radial-gradient(circle_at_top,#101a35_0%,#0d111b_55%)] py-16 text-white">
      <Container>
        <SectionHeading
          title="Built for Champions"
          subtitle="PREMIUM FACILITIES DESIGNED FOR SERIOUS PLAY"
        />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {features.map((feature, index) => (
            <div key={feature} className="rounded-lg border border-zinc-700 bg-[#171d2a] p-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#2a3346] text-[var(--ptc-accent)]">
                  {index + 1}
                </div>
                <div>
                  <p className="text-sm font-semibold">{feature}</p>
                  <p className="text-[11px] text-zinc-400">High quality setup for better sessions.</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  )
}

export default BuiltForChampionsSection
