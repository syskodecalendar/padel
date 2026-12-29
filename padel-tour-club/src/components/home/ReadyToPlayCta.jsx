import { Link } from 'react-router-dom'
import padelDetailImage from '../../assets/padel-detail-Cns4LjgL.jpg'
import Button from '../shared/Button'
import Container from '../shared/Container'

function ReadyToPlayCta() {
  return (
    <section className="relative overflow-hidden pb-16 pt-0 text-white">
      <img
        src={padelDetailImage}
        alt="Padel abstract background"
        className="absolute inset-0 h-full w-full object-cover opacity-25"
      />
      <div className="absolute inset-0 bg-[var(--ptc-dark)]/85" />
      <Container className="relative rounded-none px-6 py-14 text-center md:px-12">
        <div className="relative">
          <h2 className="font-display text-4xl md:text-5xl">Ready to Play?</h2>
        <p className="mx-auto mt-4 max-w-2xl text-zinc-300">
          Join Padel Tour Club and experience premium courts, expert coaching, and competitive play.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/pricing">
            <Button className="min-w-32">Book a Court</Button>
          </Link>
          <Link to="/courts">
            <Button variant="ghost-dark" className="min-w-32">
              View All Courts
            </Button>
          </Link>
        </div>
        </div>
      </Container>
    </section>
  )
}

export default ReadyToPlayCta
