import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import SEO from '../components/shared/SEO'
import logoImage from '../assets/padel-logo-nobg.png'

const inView = { once: true, amount: 0.15 }

const SECTION_IDS = ['bookings', 'cancellations', 'your-visit', 'general']

function TermsPage() {
  const { t } = useTranslation('terms')
  const clubName = t('clubName')

  const sections = [
    {
      id: 'bookings',
      title: t('bookingsTitle'),
      body: <p>{t('bookingsBody')}</p>,
    },
    {
      id: 'cancellations',
      title: t('cancellationsTitle'),
      body: (
        <>
          <p>{t('cancellationsIntro')}</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>{t('cancellationsRule24h')}</li>
            <li>{t('cancellationsRuleRefundTime')}</li>
            <li>{t('cancellationsRuleNoShow')}</li>
            <li>{t('cancellationsRuleClubCancel')}</li>
          </ul>
        </>
      ),
    },
    {
      id: 'your-visit',
      title: t('yourVisitTitle'),
      body: (
        <>
          <p>{t('yourVisitBody1')}</p>
          <p>{t('yourVisitBody2', { clubName })}</p>
        </>
      ),
    },
    {
      id: 'general',
      title: t('generalTitle'),
      body: <p>{t('generalBody', { clubName })}</p>,
    },
  ]

  const navLabels = {
    bookings: t('navBookings'),
    cancellations: t('navCancellations'),
    'your-visit': t('navYourVisit'),
    general: t('navGeneral'),
  }

  return (
    <div className="relative overflow-hidden py-12 sm:py-16">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,color-mix(in_srgb,var(--kc-primary)_22%,transparent),transparent_70%)]"
        aria-hidden
      />
      <SEO
        title={t('seoTitle')}
        description={t('seoDescription', { clubName })}
        canonicalPath="/terms"
        image={logoImage}
      />

      <div className="section-shell relative space-y-10 sm:space-y-14">
        <motion.header
          className="relative overflow-hidden rounded-[2rem] border border-[var(--kc-outline)] bg-[radial-gradient(120%_100%_at_0%_0%,color-mix(in_srgb,var(--kc-primary)_14%,transparent),transparent_50%),linear-gradient(165deg,color-mix(in_srgb,var(--kc-surface-low)_95%,#fff),var(--kc-surface))] p-8 shadow-[0_24px_80px_rgba(0,0,0,0.06)] sm:p-10 lg:p-12"
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[var(--kc-primary)]">{t('eyebrow')}</p>
          <h1 className="mt-3 font-display text-4xl font-black uppercase leading-[1.05] tracking-tight text-[var(--kc-text)] sm:text-5xl">
            {t('title')}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--kc-text-variant)] sm:text-lg">
            {t('intro')}
          </p>
          <nav className="mt-6 flex flex-wrap gap-2 text-xs font-bold uppercase tracking-[0.12em]">
            {SECTION_IDS.map((id) => (
              <a
                key={id}
                href={`#${id}`}
                className="rounded-full border border-[var(--kc-outline)] px-4 py-2 text-[var(--kc-text)] transition hover:border-[var(--kc-primary)]"
              >
                {navLabels[id]}
              </a>
            ))}
          </nav>
        </motion.header>

        <motion.article
          className="space-y-10 rounded-[2rem] border border-[var(--kc-outline)] bg-[var(--kc-surface)] p-8 sm:space-y-12 sm:p-10 lg:p-12"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={inView}
          transition={{ duration: 0.5 }}
        >
          {sections.map((section, index) => (
            <section key={section.id} id={section.id} className="scroll-mt-28">
              {index > 0 ? <hr className="mb-10 border-[var(--kc-outline)]" /> : null}
              <h2 className="font-display text-xl font-bold uppercase tracking-tight text-[var(--kc-text)] sm:text-2xl">
                {section.title}
              </h2>
              <div className="mt-4 space-y-4 text-sm leading-relaxed text-[var(--kc-text-variant)] sm:text-base">
                {section.body}
              </div>
            </section>
          ))}
        </motion.article>
      </div>
    </div>
  )
}

export default TermsPage
