import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'

function WhyPadelEliteSection() {
  const { t } = useTranslation('home')
  const sectionTransition = { duration: 0.72, ease: [0.22, 1, 0.36, 1] }

  const features = [
    { title: t('whyCourtsTitle'), description: t('whyCourtsBody'), icon: '🎾' },
    { title: t('whyCoachingTitle'), description: t('whyCoachingBody'), icon: '🏆' },
    { title: t('whyEquipmentTitle'), description: t('whyEquipmentBody'), icon: '🛍️' },
    { title: t('whyCommunityTitle'), description: t('whyCommunityBody'), icon: '🤝' },
  ]

  return (
    <motion.section
      className="bg-[var(--kc-surface-low)] py-24 sm:py-32"
      initial={{ opacity: 0, y: 70 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.4 }}
      transition={sectionTransition}
    >
      <div className="section-shell">
        <div className="mb-16 text-center sm:mb-20">
          <h2 className="font-display text-4xl font-extrabold uppercase text-[var(--kc-text)] sm:text-5xl">
            {t('whyTitle')}
          </h2>
          <div className="mx-auto mt-4 h-1 w-20 bg-[var(--kc-primary)]" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature, index) => (
            <motion.article
              key={feature.title}
              className="rounded-2xl border border-white/5 bg-[var(--kc-surface-high)] p-7 transition duration-300 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(250,189,0,0.12)]"
              initial={{ opacity: 0, y: 30, scale: 0.98 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{
                duration: 0.5,
                ease: [0.22, 1, 0.36, 1],
                delay: 0.2 + index * 0.11,
              }}
            >
              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--kc-primary)]/15 text-2xl">
                <span>{feature.icon}</span>
              </div>
              <h3 className="font-display text-2xl font-bold text-[var(--kc-text)]">{feature.title}</h3>
              <p className="mt-3 font-body text-sm text-[var(--kc-text-variant)]">
                {feature.description}
              </p>
            </motion.article>
          ))}
        </div>
      </div>
    </motion.section>
  )
}

export default WhyPadelEliteSection
