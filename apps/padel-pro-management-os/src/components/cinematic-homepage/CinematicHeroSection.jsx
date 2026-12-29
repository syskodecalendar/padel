import { motion, useScroll, useTransform } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { navigateToBooking } from '../../utils/authReturnTo'

function CinematicHeroSection() {
  const navigate = useNavigate()
  const { t } = useTranslation('home')
  const { scrollY } = useScroll()
  const bgY = useTransform(scrollY, [0, 600], [0, 80])
  const contentY = useTransform(scrollY, [0, 600], [0, -30])

  return (
    <section className="relative flex h-screen w-full items-center overflow-hidden">
      <motion.div style={{ y: bgY }} className="absolute inset-0 z-0">
        <div className="absolute inset-0 z-10 bg-gradient-to-r from-[#1A1718]/75 via-[#1A1718]/45 to-transparent" />
        <img
          src="https://lh3.googleusercontent.com/aida-public/AB6AXuAQLF6wIAnLgGDTSjSgZxQEWBDEdLh48BE9XFJ8WiwDf0P92YYE-kL209JRTQ5aAhjkdS5DNQsk8jQEBVKVPyGoMe8_l5VUpfGjlrZveNKj7Ix6ET6qCGpXDi2nbMJ_Zldp7WKQZ8_sMjxC3BURQvKaZPb4rW1H9LRJ1-P9YVmaNHaQ5-p62KO3BlPAGMYNwgP-BxoKrV9GuKnXbGWpwYpFDOIRwWPrWvA5QiIkRbSxiCUcPPjt10zD5LlgyiWbclgr-Bfx1Z9Bw3U"
          alt={t('heroImageAlt')}
          className="h-full w-full object-cover brightness-90"
        />
      </motion.div>

      <motion.div style={{ y: contentY }} className="section-shell relative z-20 flex justify-center">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }} className="max-w-2xl text-center">
          <h1 className="font-display text-6xl font-black uppercase leading-[0.92] tracking-[-0.04em] text-white sm:text-7xl lg:text-[80px]">
            {t('heroTitleLine1')} <br />
            <span className="text-[var(--kc-primary)]">{t('heroTitleHighlight')}</span>
          </h1>
          <p className="mx-auto mt-6 max-w-lg font-body text-lg text-white/70">
            {t('heroSubtitle')}
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <button
              type="button"
              className="rounded-full bg-[var(--kc-primary)] px-8 py-4 text-sm font-black uppercase tracking-[0.14em] text-[var(--kc-text)] transition hover:scale-105 hover:-translate-y-0.5"
              onClick={() => navigateToBooking(navigate)}
            >
              {t('heroBookCourt')}
            </button>
            <button
              type="button"
              className="rounded-full border-2 border-white px-8 py-4 text-sm font-black uppercase tracking-[0.14em] text-white transition hover:-translate-y-0.5 hover:bg-white hover:text-[var(--kc-text)]"
              onClick={() => navigate('/about')}
            >
              {t('heroExploreClub')}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </section>
  )
}

export default CinematicHeroSection
