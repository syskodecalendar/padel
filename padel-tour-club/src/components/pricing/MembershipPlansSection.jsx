import { membershipPlans } from '../../data/pricing'
import Container from '../shared/Container'
import SectionHeading from '../shared/SectionHeading'
import MembershipCard from './MembershipCard'

function MembershipPlansSection() {
  return (
    <section className="py-12">
      <Container>
        <SectionHeading title="Membership Plans" subtitle="Choose the plan that matches your game. All plans include access to our premium facilities." />
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {membershipPlans.map((plan) => (
            <MembershipCard key={plan.name} plan={plan} />
          ))}
        </div>
      </Container>
    </section>
  )
}

export default MembershipPlansSection
