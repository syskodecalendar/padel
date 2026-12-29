import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'

function BeyondGameSection() {
  const { t } = useTranslation('home')

  const points = [
    { title: t('beyondFastPacedTitle'), description: t('beyondFastPacedBody') },
    { title: t('beyondEasyToLearnTitle'), description: t('beyondEasyToLearnBody') },
    { title: t('beyondSocialFunTitle'), description: t('beyondSocialFunBody') },
  ]

  const featureCards = [
    {
      title: t('beyondWhatToExpectTitle'),
      body: t('beyondWhatToExpectBody'),
      className:
        'rounded-2xl border-l-4 border-[var(--kc-primary)] bg-[var(--kc-surface-high)] p-8',
      titleClass: 'text-[var(--kc-primary)]',
      bodyClass: 'text-[var(--kc-text-variant)]',
    },
    {
      title: t('beyondClubExperienceTitle'),
      body: t('beyondClubExperienceBody'),
      className:
        'rounded-2xl border-l-4 border-[var(--kc-secondary)] bg-[var(--kc-surface-high)] p-8',
      titleClass: 'text-[var(--kc-secondary)]',
      bodyClass: 'text-[var(--kc-text-variant)]',
    },
    {
      title: null,
      body: t('beyondTagline'),
      className: 'rounded-2xl bg-[var(--kc-primary)] p-8 text-[var(--kc-text)]',
      titleClass: '',
      bodyClass: 'font-display text-2xl font-black uppercase italic',
    },
  ]

  return (
    <section className="relative overflow-hidden py-24 sm:py-32">
      <div className="section-shell relative z-10">
        <div className="grid gap-16 lg:grid-cols-2 lg:gap-24">
          <div>
            <span className="text-sm font-bold uppercase tracking-[0.16em] text-[var(--kc-primary)]">
              {t('beyondEyebrow')}
            </span>
            <h2 className="font-display mt-3 text-4xl font-extrabold text-[var(--kc-text)] sm:text-5xl">
              {t('beyondTitle')}
            </h2>
            <div className="mt-10 space-y-8">
              {points.map((point) => (
                <div key={point.title} className="flex gap-4">
                  <span className="mt-1 text-xl text-[var(--kc-primary)]">✦</span>
                  <div>
                    <h3 className="font-display text-2xl font-bold text-[var(--kc-text)]">{point.title}</h3>
                    <p className="mt-2 font-body text-[var(--kc-text-variant)]">{point.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="grid gap-4">
            {featureCards.map((card, index) => (
              <motion.article
                key={card.body}
                className={card.className}
                initial={{ opacity: 0, x: 72 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{
                  duration: 0.62,
                  ease: [0.22, 1, 0.36, 1],
                  delay: index * 0.18,
                }}
              >
                {card.title ? (
                  <p className={`text-sm font-bold uppercase tracking-[0.16em] ${card.titleClass}`}>{card.title}</p>
                ) : null}
                <p className={card.title ? `mt-3 text-base ${card.bodyClass}` : card.bodyClass}>{card.body}</p>
              </motion.article>
            ))}
          </div>
        </div>
      </div>
      <div className="pointer-events-none absolute -bottom-10 right-[-120px] hidden opacity-10 lg:block">
        <p className="font-display text-[260px] font-black italic tracking-[-0.04em]">PADEL</p>
      </div>
    </section>
  )
}

export default BeyondGameSection
