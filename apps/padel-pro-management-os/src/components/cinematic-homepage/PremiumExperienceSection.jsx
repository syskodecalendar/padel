import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'

function PremiumExperienceSection() {
  const { t } = useTranslation('home')
  const signatures = [
    t('premiumSignatureCourts'),
    t('premiumSignatureTraining'),
    t('premiumSignatureEvents'),
  ]

  return (
    <section className="section-shell py-24 sm:py-32">
      <div className="relative overflow-hidden rounded-[2rem] border border-[var(--kc-outline)] bg-[radial-gradient(120%_140%_at_0%_0%,color-mix(in_srgb,var(--kc-primary)_16%,transparent),transparent_48%),linear-gradient(145deg,color-mix(in_srgb,var(--kc-surface-low)_92%,#000),var(--kc-surface))] p-6 shadow-[0_28px_90px_rgba(0,0,0,0.35)] sm:p-10 lg:p-12">
        <div className="pointer-events-none absolute -left-16 top-16 h-44 w-44 rounded-full bg-[var(--kc-primary)]/18 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 -top-16 h-52 w-52 rounded-full bg-[#bea25f]/16 blur-3xl" />

        <div className="relative grid items-center gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14">
        <motion.div
          className="order-2 lg:order-1"
          initial={{ opacity: 0, x: -80 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.45 }}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        >
          <h2 className="mt-5 max-w-[16ch] font-display text-4xl font-black leading-[0.98] text-[var(--kc-text)] sm:text-5xl lg:text-6xl">
            {t('premiumTitleLine1')}
            <br />
            <span className="text-[var(--kc-primary)]">{t('premiumTitleLine2')}</span>
          </h2>
          <p className="mt-6 max-w-[54ch] text-sm leading-relaxed text-[var(--kc-text-variant)] sm:text-base">
            {t('premiumParagraph1')}
          </p>
          <p className="mt-4 max-w-[54ch] text-sm leading-relaxed text-[var(--kc-text-variant)] sm:text-base">
            {t('premiumParagraph2')}
          </p>
          <p className="mt-4 max-w-[54ch] text-sm leading-relaxed text-[var(--kc-text-variant)] sm:text-base">
            {t('premiumParagraph3')}
          </p>

          <div className="mt-8 space-y-3">
            {signatures.map((item) => (
              <div key={item} className="flex items-start gap-3">
                <span className="mt-1 h-2 w-2 rounded-full bg-[var(--kc-primary)]" />
                <p className="text-sm text-[var(--kc-text)]">{item}</p>
              </div>
            ))}
          </div>

        </motion.div>

        <motion.div
          className="order-1 lg:order-2"
          initial={{ opacity: 0, x: 80 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.45 }}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1], delay: 0.08 }}
        >
          <div className="relative">
            <div className="absolute -left-4 -top-4 right-10 bottom-10 rounded-[1.75rem] border border-white/10 bg-white/[0.02]" />
            <div className="relative overflow-hidden rounded-[1.75rem] border border-[var(--kc-outline)] shadow-[0_22px_65px_rgba(0,0,0,0.45)]">
              <motion.img
                src="https://lh3.googleusercontent.com/aida-public/AB6AXuAlJOA7Nduw33tfuSW2oEUj0iZ41gaFnswM76R3WlPsVCuzE1on3mcrucdWT_XGl0msl-rk7mWwQFW6v2biGB2BPetuveoZm2ZBF1dcmM3bAYJyF_xmL_0-eOO-dhxMvgBeWeBazpikHMz7-A2uIbKj-P7AyKq1AL-ycI0oEWoJhVtZxgvQrus0oTgqGbJdAxHmrtcbJVl4df45N7kkvPUhf228BE31JzwYjn6D3gofImRtBfjvwyyPz_zfZhHIz3H2zPttGB3IL3c"
                alt={t('premiumImageAlt')}
                className="h-[420px] w-full object-cover sm:h-[520px]"
                loading="lazy"
                initial={{ scale: 1.08 }}
                whileInView={{ scale: 1 }}
                viewport={{ once: true, amount: 0.45 }}
                transition={{ duration: 1.05, ease: 'easeOut' }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
            </div>

          </div>
        </motion.div>
      </div>
      </div>
    </section>
  )
}

export default PremiumExperienceSection
