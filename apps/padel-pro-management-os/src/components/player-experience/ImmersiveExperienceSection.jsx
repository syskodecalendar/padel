import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { useRef } from 'react'
import SectionTitle from '../shared/SectionTitle'

function ImmersiveExperienceSection({ smashImage, rallyImage }) {
  const sectionRef = useRef(null)
  const reduceMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  })

  // Strong stacked vertical parallax for clear depth.
  const layerOneY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, -180])
  const layerTwoY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, -90])
  const layerOneScale = useTransform(scrollYProgress, [0, 1], reduceMotion ? [1, 1] : [1, 0.93])
  const layerTwoScale = useTransform(scrollYProgress, [0, 1], reduceMotion ? [1, 1] : [1, 0.97])
  const layerOneOpacity = useTransform(scrollYProgress, [0, 1], reduceMotion ? [1, 1] : [1, 0.7])

  return (
    <section
      ref={sectionRef}
      className="mx-auto w-[min(96vw,1700px)] px-2 py-16 sm:w-[min(97vw,1900px)] sm:px-3 sm:py-24"
    >
      <div className="relative min-h-[1000px] sm:min-h-[1200px]">
        <motion.div
          style={{ y: layerOneY, scale: layerOneScale, opacity: layerOneOpacity }}
          className="sticky top-20 z-20 rounded-3xl border border-white/10 bg-black/50 p-4 backdrop-blur sm:p-6"
        >
          <div className="grid items-center gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <SectionTitle title="The" accent="Smash" />
              <p className="mt-4 text-sm text-white/60 sm:text-base">
                Pro-grade turf and world-class lighting deliver fast movement, precise control, and
                high-intensity play from the first rally.
              </p>
            </div>
            <div className="md:col-span-7 overflow-hidden rounded-2xl border border-white/10">
              <img src={smashImage} alt="Immersive padel smash" className="h-full w-full object-cover" />
            </div>
          </div>
        </motion.div>

        <motion.div
          style={{ y: layerTwoY, scale: layerTwoScale }}
          className="sticky top-36 z-30 mt-10 rounded-3xl border border-white/10 bg-black/70 p-4 backdrop-blur sm:mt-20 sm:p-6"
        >
          <div className="grid items-center gap-8 md:grid-cols-12">
            <div className="md:col-span-7 overflow-hidden rounded-2xl border border-white/10">
              <img src={rallyImage} alt="Immersive padel rally" className="h-full w-full object-cover" />
            </div>
            <div className="md:col-span-5">
              <SectionTitle title="The" accent="Rally" />
              <p className="mt-4 text-sm text-white/60 sm:text-base">
                Strategy over strength. Padel is geometry, patience, and teamwork in every exchange.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}

export default ImmersiveExperienceSection
