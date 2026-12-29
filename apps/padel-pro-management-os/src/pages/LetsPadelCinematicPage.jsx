import BeyondGameSection from '../components/cinematic-homepage/BeyondGameSection'
import CinematicCtaSection from '../components/cinematic-homepage/CinematicCtaSection'
import CinematicHeroSection from '../components/cinematic-homepage/CinematicHeroSection'
import PremiumExperienceSection from '../components/cinematic-homepage/PremiumExperienceSection'
import ScoreboardTicker from '../components/cinematic-homepage/ScoreboardTicker'
import WhyPadelEliteSection from '../components/cinematic-homepage/WhyPadelEliteSection'
import { motion } from 'framer-motion'

const sectionVariant = {
  hidden: { opacity: 0, y: 72, scale: 0.92, filter: 'blur(8px)' },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: 'blur(0px)',
    transition: { duration: 0.75, ease: [0.22, 1, 0.36, 1] },
  },
}

function RevealSection({ children, delay = 0 }) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.4 }}
      variants={sectionVariant}
      transition={{ delay }}
      whileHover={{ y: -6, scale: 1.01 }}
    >
      {children}
    </motion.div>
  )
}

function LetsPadelCinematicPage() {
  return (
    <div className="w-full">
      {/* Original static HTML render preserved as requested */}
      {/*
      <section className="mx-auto w-full max-w-[1500px] px-3 py-4">
        <iframe src="/stitch/lets-padel-cinematic-homepage.html" title="Let's Padel Cinematic Homepage" className="h-[calc(100vh-140px)] w-full rounded-2xl border border-slate-200 bg-white shadow-sm" />
      </section>
      */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
      >
        <CinematicHeroSection />
      </motion.div>
      <RevealSection delay={0.02}>
        <PremiumExperienceSection />
      </RevealSection>
      <RevealSection delay={0.03}>
        <WhyPadelEliteSection />
      </RevealSection>
      <RevealSection delay={0.04}>
        <BeyondGameSection />
      </RevealSection>
      <RevealSection delay={0.05}>
        <ScoreboardTicker />
      </RevealSection>
      <RevealSection delay={0.06}>
        <CinematicCtaSection />
      </RevealSection>
    </div>
  )
}

export default LetsPadelCinematicPage
