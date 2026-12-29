import { Link } from 'react-router-dom'
import courtsAerialImage from '../../assets/courts-aerial-DRNP8ot0.jpg'
import padelDetailImage from '../../assets/padel-detail-Cns4LjgL.jpg'
import Button from '../shared/Button'
import Container from '../shared/Container'

function IndoorCourtsSection() {
  return (
    <section className="py-16">
      <Container className="grid items-center gap-10 md:grid-cols-2">
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-[var(--ptc-accent)]">Facilities</p>
          <h3 className="font-display text-4xl font-semibold">6 Indoor Premium Courts</h3>
          <p className="mt-3 text-sm text-[var(--ptc-muted)]">
            Designed for consistent bounce, comfort, and pro-level indoor match experience.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-[var(--ptc-muted)]">
            <li>✓ Climate controlled courts</li>
            <li>✓ LED tournament lighting</li>
            <li>✓ Professional turf condition</li>
            <li>✓ Live booking and scheduling</li>
          </ul>
          <Link to="/courts" className="mt-8 inline-block">
            <Button className="px-5">View All Courts</Button>
          </Link>
        </div>
        <div className="relative">
          <img
            src={courtsAerialImage}
            alt="Indoor padel courts"
            className="h-80 w-full rounded-xl object-cover"
          />
          <img
            src={padelDetailImage}
            alt="Court thumbnail"
            className="absolute -bottom-6 left-6 h-24 w-36 rounded-lg border-4 border-white object-cover"
          />
        </div>
      </Container>
    </section>
  )
}

export default IndoorCourtsSection
