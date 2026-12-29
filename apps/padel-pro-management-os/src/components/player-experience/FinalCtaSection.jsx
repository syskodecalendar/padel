import PrimaryCTAButton from '../shared/buttons/PrimaryCTAButton'

function FinalCtaSection() {
  return (
    <section className="section-shell py-20 text-center sm:py-28">
      <h2 className="font-display text-4xl font-bold uppercase leading-tight text-white sm:text-6xl">
        Ready to <span className="text-lime-300">Play?</span>
      </h2>
      <p className="mx-auto mt-4 max-w-xl text-sm text-white/60 sm:text-base">
        Join the elite and secure your court now for a premium padel experience.
      </p>
      <PrimaryCTAButton className="mt-8 bg-lime-300 px-10 py-4 text-sm">
        Book My Court Now
      </PrimaryCTAButton>
    </section>
  )
}

export default FinalCtaSection
