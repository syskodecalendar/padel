import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import SEO from '../components/shared/SEO'
import logoImage from '../assets/padel-logo-nobg.png'
import { CLUB_CONTACT } from '../config/clubContact'

const clubLocation = {
  mapEmbedUrl:
    'https://www.google.com/maps?q=26.2063957,50.5971543&z=16&ie=UTF8&iwloc=&output=embed',
  mapOpenUrl: 'https://maps.app.goo.gl/HnHwdZmgYCnQFVms7',
}

const inView = { once: true, amount: 0.25 }

function PhoneIcon({ className }) {
  return (
    <svg className={className} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  )
}

function WhatsAppIcon({ className }) {
  return (
    <svg className={className} width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  )
}

function PinIcon({ className }) {
  return (
    <svg className={className} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  )
}

function ContactPage() {
  const { t } = useTranslation('contact')
  const addressLines = [t('addressLine1'), t('addressLine2'), t('addressLine3')]

  return (
    <div className="relative overflow-hidden py-12 sm:py-16">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,color-mix(in_srgb,var(--kc-primary)_22%,transparent),transparent_70%)]" aria-hidden />
      <SEO
        title={t('seoTitle')}
        description={t('seoDescription')}
        canonicalPath="/contact"
        image={logoImage}
      />

      <div className="section-shell relative space-y-10 sm:space-y-14">
        <motion.header
          className="relative overflow-hidden rounded-[2rem] border border-[var(--kc-outline)] bg-[radial-gradient(120%_100%_at_0%_0%,color-mix(in_srgb,var(--kc-primary)_14%,transparent),transparent_50%),linear-gradient(165deg,color-mix(in_srgb,var(--kc-surface-low)_95%,#fff),var(--kc-surface))] p-8 shadow-[0_24px_80px_rgba(0,0,0,0.06)] sm:p-10 lg:p-12"
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="pointer-events-none absolute -right-16 top-8 h-40 w-40 rounded-full bg-[var(--kc-primary)]/12 blur-3xl" aria-hidden />
          <div className="pointer-events-none absolute -left-10 bottom-0 h-32 w-32 rounded-full bg-[color-mix(in_srgb,var(--kc-secondary)_18%,transparent)] blur-3xl" aria-hidden />
          <div className="relative max-w-3xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[var(--kc-primary)]">{t('eyebrow')}</p>
            <h1 className="mt-3 font-display text-4xl font-black uppercase leading-[1.05] tracking-tight text-[var(--kc-text)] sm:text-5xl lg:text-[3.25rem]">
              {t('title')}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--kc-text-variant)] sm:text-lg">
              {t('intro')}
            </p>
          </div>
        </motion.header>

        <div className="grid items-start gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-10">
          <motion.div
            className="order-1 flex min-h-0 flex-col self-stretch lg:order-2 lg:col-span-8"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={inView}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <div className="relative flex min-h-[280px] flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] shadow-[0_20px_50px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] lg:min-h-0">
              <div className="absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-[color-mix(in_srgb,var(--kc-primary)_45%,transparent)] to-transparent" aria-hidden />
              <iframe
                title={t('mapTitle')}
                src={clubLocation.mapEmbedUrl}
                className="min-h-[280px] w-full flex-1 border-0 lg:min-h-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </motion.div>

          <div className="order-2 flex flex-col gap-6 self-stretch lg:order-1 lg:col-span-4">
            <motion.a
              href={CLUB_CONTACT.whatsapp.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative block overflow-hidden rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] p-6 shadow-[0_12px_40px_rgba(0,0,0,0.05)] transition hover:border-[color-mix(in_srgb,var(--kc-primary)_45%,var(--kc-outline))] hover:shadow-[0_16px_48px_rgba(0,0,0,0.08)] sm:p-7"
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={inView}
              transition={{ duration: 0.45, ease: 'easeOut' }}
            >
              <div className="absolute right-4 top-4 h-20 w-20 rounded-full bg-[var(--kc-primary)]/10 blur-2xl transition group-hover:bg-[var(--kc-primary)]/18" aria-hidden />
              <div className="relative flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--kc-primary)_16%,transparent)] text-[var(--kc-primary)]">
                  <WhatsAppIcon className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
                    {t('labelWhatsapp')}
                  </p>
                  <p className="mt-2 font-display text-2xl font-bold tracking-tight text-[var(--kc-text)] sm:text-3xl">
                    {CLUB_CONTACT.whatsapp.display}
                  </p>
                  <p className="mt-2 text-xs font-medium text-[var(--kc-primary)]">{t('tapWhatsApp')}</p>
                </div>
              </div>
            </motion.a>

            <motion.a
              href={`tel:${CLUB_CONTACT.landline.tel}`}
              className="group relative block overflow-hidden rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] p-6 shadow-[0_12px_40px_rgba(0,0,0,0.05)] transition hover:border-[color-mix(in_srgb,var(--kc-primary)_45%,var(--kc-outline))] hover:shadow-[0_16px_48px_rgba(0,0,0,0.08)] sm:p-7"
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={inView}
              transition={{ duration: 0.45, ease: 'easeOut', delay: 0.04 }}
            >
              <div className="absolute right-4 top-4 h-20 w-20 rounded-full bg-[var(--kc-primary)]/10 blur-2xl transition group-hover:bg-[var(--kc-primary)]/18" aria-hidden />
              <div className="relative flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--kc-primary)_16%,transparent)] text-[var(--kc-primary)]">
                  <PhoneIcon className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
                    {t('labelLandline')}
                  </p>
                  <p className="mt-2 font-display text-2xl font-bold tracking-tight text-[var(--kc-text)] sm:text-3xl">
                    {CLUB_CONTACT.landline.display}
                  </p>
                  <p className="mt-2 text-xs font-medium text-[var(--kc-primary)]">{t('tapCall')}</p>
                </div>
              </div>
            </motion.a>

            <motion.div
              className="relative overflow-hidden rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] p-6 sm:p-7"
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={inView}
              transition={{ duration: 0.45, ease: 'easeOut', delay: 0.06 }}
            >
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] text-[var(--kc-primary)]">
                  <PinIcon className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--kc-primary-soft)]">{t('labelAddress')}</p>
                  <h2 className="mt-2 font-display text-lg font-bold text-[var(--kc-text)]">{t('clubName')}</h2>
                  <address className="mt-3 space-y-1 not-italic text-sm leading-relaxed text-[var(--kc-text-variant)]">
                    {addressLines.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </address>
                  <a
                    href={clubLocation.mapOpenUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-5 inline-flex items-center justify-center rounded-full bg-[var(--kc-primary)] px-5 py-2.5 text-xs font-black uppercase tracking-[0.14em] text-[var(--kc-text)] shadow-sm transition hover:brightness-105"
                  >
                    {t('openInGoogleMaps')}
                  </a>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ContactPage
