import { Link } from 'react-router-dom'
import heroPadelActionImage from '../../assets/hero-padel-action-DADzMDyo.jpg'
import Button from '../shared/Button'
import Container from '../shared/Container'

function HeroSection() {
  return (
    <section className="relative z-10 overflow-hidden py-20 text-white md:py-28">
      <img
        src={heroPadelActionImage}
        alt="Padel court hero background"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(13,17,27,0.82),rgba(13,17,27,0.45),rgba(13,17,27,0.82))]" />
      <Container className="relative text-center">
        <div className="mx-auto max-w-3xl">
          <p className="mx-auto mb-4 inline-flex rounded-full border border-orange-300/50 bg-black/30 px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-orange-200">
            Premium Indoor Padel Club
          </p>
          <h1 className="font-display text-5xl font-bold leading-[0.95] md:text-7xl">
            Where Every
            <br />
            <span className="text-[var(--ptc-accent)]">Rally</span> Counts
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-sm text-zinc-200 md:text-base">
            World-class courts, professional coaching, and a vibrant competitive community.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/courts">
              <Button className="min-w-32">Book a Court</Button>
            </Link>
            <Link to="/pricing">
              <Button variant="ghost-dark" className="min-w-32">
                Explore Plans
              </Button>
            </Link>
          </div>
        </div>
      </Container>
    </section>
  )
}

export default HeroSection
