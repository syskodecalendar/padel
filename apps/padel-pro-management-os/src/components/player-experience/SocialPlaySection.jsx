import CircularGallery from './CircularGallery'

function SocialPlaySection({ cards }) {
  const galleryItems = cards.map((card) => ({
    image: card.image,
    text: card.title,
  }))

  return (
    <section className="border-y border-white/10 bg-[#090909] py-16 sm:py-24">
      <div className="section-shell">
        <div className="text-center">
          <h2 className="font-display text-3xl font-bold uppercase text-white sm:text-5xl">
            Play Together. Compete. Repeat.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm text-white/60">
            The social heart of our club, where players connect beyond the court.
          </p>
        </div>
        <div className="mt-10" style={{ height: '600px', position: 'relative' }}>
          <CircularGallery
            items={galleryItems}
            textColor="#ffffff"
            bend={1}
            borderRadius={0.05}
            scrollSpeed={2}
            scrollEase={0.05}
          />
        </div>
      </div>
    </section>
  )
}

export default SocialPlaySection
