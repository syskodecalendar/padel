import { AnimatePresence, motion } from 'framer-motion'
import { useState, type MouseEvent } from 'react'

type CourtImageCarouselProps = {
  images: string[]
  alt: string
  className?: string
}

function CourtImageCarousel({ images, alt, className = '' }: CourtImageCarouselProps) {
  const slides = images.length > 0 ? images : []
  const [index, setIndex] = useState(0)
  const activeIndex = slides.length > 0 ? index % slides.length : 0
  const hasMultiple = slides.length > 1

  const goPrev = (event: MouseEvent) => {
    event.stopPropagation()
    if (!hasMultiple) return
    setIndex((prev) => (prev - 1 + slides.length) % slides.length)
  }

  const goNext = (event: MouseEvent) => {
    event.stopPropagation()
    if (!hasMultiple) return
    setIndex((prev) => (prev + 1) % slides.length)
  }

  if (slides.length === 0) {
    return (
      <div className={`flex h-full w-full items-center justify-center bg-[var(--kc-surface-high)] ${className}`}>
        <span className="text-[10px] uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">No image</span>
      </div>
    )
  }

  return (
    <div className={`relative h-full w-full overflow-hidden ${className}`}>
      <AnimatePresence mode="wait">
        <motion.img
          key={slides[activeIndex]}
          src={slides[activeIndex]}
          alt={alt}
          loading="lazy"
          initial={{ opacity: 0.6 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0.6 }}
          transition={{ duration: 0.2 }}
          className="absolute inset-0 h-full w-full object-cover"
        />
      </AnimatePresence>

      {hasMultiple ? (
        <>
          <button
            type="button"
            onClick={goPrev}
            className="absolute left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--kc-outline)] bg-[color-mix(in_srgb,var(--kc-surface-low)_88%,transparent)] text-sm text-[var(--kc-text)]"
            aria-label="Previous court image"
          >
            &#8592;
          </button>
          <button
            type="button"
            onClick={goNext}
            className="absolute right-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--kc-outline)] bg-[color-mix(in_srgb,var(--kc-surface-low)_88%,transparent)] text-sm text-[var(--kc-text)]"
            aria-label="Next court image"
          >
            &#8594;
          </button>
          <div className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">
            {slides.map((slide, slideIndex) => (
              <button
                key={`${slide}-${slideIndex}`}
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  setIndex(slideIndex)
                }}
                className={`h-1.5 rounded-full transition ${
                  slideIndex === activeIndex
                    ? 'w-4 bg-[var(--kc-primary)]'
                    : 'w-1.5 bg-[color-mix(in_srgb,var(--kc-text)_35%,transparent)]'
                }`}
                aria-label={`Show court image ${slideIndex + 1}`}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}

export default CourtImageCarousel
