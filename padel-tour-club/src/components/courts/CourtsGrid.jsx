import { courts } from '../../data/courts'
import Container from '../shared/Container'
import CourtCard from './CourtCard'

function CourtsGrid() {
  return (
    <section className="pb-16">
      <Container className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {courts.map((court) => (
          <CourtCard key={court.id} court={court} />
        ))}
      </Container>
    </section>
  )
}

export default CourtsGrid
