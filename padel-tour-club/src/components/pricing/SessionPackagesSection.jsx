import { sessionPackages } from '../../data/pricing'
import Container from '../shared/Container'
import SectionHeading from '../shared/SectionHeading'
import SessionPackageCard from './SessionPackageCard'

function SessionPackagesSection() {
  return (
    <section className="pb-16 pt-4">
      <Container>
        <SectionHeading title="Session Packages" subtitle="Buy in bulk and save. Perfect for regular players." />
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {sessionPackages.map((pkg) => (
            <SessionPackageCard key={pkg.name} pkg={pkg} />
          ))}
        </div>
      </Container>
    </section>
  )
}

export default SessionPackagesSection
