import Container from '../shared/Container'
import SectionHeading from '../shared/SectionHeading'

function CourtsHeader() {
  return (
    <section className="py-10">
      <Container>
        <SectionHeading title="Our Courts" subtitle="6 premium indoor courts with professional facilities" centered={false} />
      </Container>
    </section>
  )
}

export default CourtsHeader
