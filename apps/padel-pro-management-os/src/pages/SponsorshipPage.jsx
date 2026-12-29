import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import PrimaryCTAButton from '../components/shared/buttons/PrimaryCTAButton'
import GhostCTAButton from '../components/shared/buttons/GhostCTAButton'
import RecaptchaField from '../components/shared/RecaptchaField'
import { motion } from 'framer-motion'
import { partnerEnquiryApi, formatApiError } from '../api/client'
import { CLUB_CONTACT } from '../config/clubContact'
import { isRecaptchaConfigured } from '../config/recaptcha'
import {
  BAHRAIN_COUNTRY_CODE,
  formatBahrainPhoneE164,
  getBahrainPhoneValidationError,
  sanitizeBahrainLocalPhone,
} from '../utils/bahrainPhone'

const benefits = ['benefit1', 'benefit2', 'benefit3', 'benefit4']

const audienceItems = [
  { titleKey: 'audience1Title', bodyKey: 'audience1Body' },
  { titleKey: 'audience2Title', bodyKey: 'audience2Body' },
  { titleKey: 'audience3Title', bodyKey: 'audience3Body' },
  { titleKey: 'audience4Title', bodyKey: 'audience4Body' },
]

const inViewConfig = { once: true, amount: 0.4 }

const emptyForm = {
  name: '',
  company: '',
  email: '',
  phone: '',
  sponsorshipGoal: '',
}

function SponsorshipPage() {
  const { t } = useTranslation('sponsorship')
  const recaptchaRef = useRef(null)
  const [form, setForm] = useState(emptyForm)
  const [captchaToken, setCaptchaToken] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(null)

  const resetCaptcha = () => {
    recaptchaRef.current?.reset()
    setCaptchaToken(null)
  }

  const updateField = (key) => (event) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }))
    if (error) setError('')
    if (success) setSuccess(null)
  }

  const updatePhone = (event) => {
    setForm((prev) => ({ ...prev, phone: sanitizeBahrainLocalPhone(event.target.value) }))
    if (error) setError('')
    if (success) setSuccess(null)
  }

  const phoneErrorRaw = getBahrainPhoneValidationError(form.phone)
  const phoneError = phoneErrorRaw === 'Enter an 8-digit Bahrain number.'
    ? t('errorPhoneEightDigits')
    : phoneErrorRaw === 'Use a valid Bahrain mobile or landline number.'
      ? t('errorPhoneInvalidBahrain')
      : phoneErrorRaw

  const onSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess(null)

    if (isRecaptchaConfigured && !captchaToken) {
      setError(t('errorCaptchaRequired'))
      return
    }

    if (phoneError) {
      setError(phoneError)
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        name: form.name.trim(),
        company: form.company.trim() || null,
        email: form.email.trim(),
        phone: formatBahrainPhoneE164(form.phone),
        sponsorshipGoal: form.sponsorshipGoal.trim(),
      }
      if (captchaToken) {
        payload.captchaToken = captchaToken
      }

      await partnerEnquiryApi.submit(payload)
      setSuccess(t('successSubmitted'))
      setForm(emptyForm)
      resetCaptcha()
    } catch (err) {
      const message = formatApiError(err)
      setError(message)
      if (/captcha/i.test(message)) {
        resetCaptcha()
      }
    } finally {
      setSubmitting(false)
    }
  }

  const captchaRequired = isRecaptchaConfigured
  const submitDisabled = submitting || !!success || (captchaRequired && !captchaToken)

  return (
    <motion.div
      className="py-10 sm:py-14"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
    >
      <motion.div
        className="section-shell space-y-8 sm:space-y-12"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut', delay: 0.05 }}
      >
        <motion.section
          className="glass-panel rounded-3xl border border-[var(--kc-outline)] p-7 sm:p-10"
          initial={{ opacity: 0, y: 34 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={inViewConfig}
          transition={{ duration: 0.55, ease: 'easeOut' }}
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[var(--kc-primary-soft)]">{t('eyebrow')}</p>
          <h1 className="mt-3 font-display text-4xl font-black uppercase tracking-tight text-[var(--kc-text)] sm:text-5xl">
            {t('title')}
          </h1>
          <p className="mt-4 max-w-3xl text-sm text-[var(--kc-text-variant)] sm:text-base">
            {t('intro')}
          </p>
          <motion.div
            className="mt-7 flex flex-wrap gap-3"
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={inViewConfig}
            transition={{ duration: 0.4, ease: 'easeOut', delay: 0.1 }}
          >
            <PrimaryCTAButton href={CLUB_CONTACT.whatsapp.href}>{t('contactPartnerships')}</PrimaryCTAButton>
            <GhostCTAButton type="button">{t('downloadDeck')}</GhostCTAButton>
          </motion.div>
        </motion.section>

        <section className="grid gap-5 md:grid-cols-2">
          <motion.article
            className="kc-card flex h-full flex-col p-6 sm:p-7"
            initial={{ opacity: 0, x: -36 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={inViewConfig}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-[var(--kc-text)]">{t('whySponsorTitle')}</h2>
            <motion.div
              className="mt-5 grid flex-1 gap-3 sm:grid-cols-2"
              initial="hidden"
              whileInView="visible"
              viewport={inViewConfig}
              variants={{
                hidden: {},
                visible: { transition: { staggerChildren: 0.06 } },
              }}
            >
              {benefits.map((benefitKey, index) => (
                <motion.div
                  key={benefitKey}
                  variants={{
                    hidden: { opacity: 0, y: 16 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
                  }}
                  className="flex h-full min-h-[140px] flex-col rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] p-4"
                >
                  <span
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--kc-primary)_16%,transparent)] text-xs font-bold text-[var(--kc-primary)]"
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--kc-text)]">{t(benefitKey)}</p>
                </motion.div>
              ))}
            </motion.div>
          </motion.article>
          <motion.article
            className="kc-card p-6 sm:p-7"
            initial={{ opacity: 0, x: 36 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={inViewConfig}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-[var(--kc-text)]">{t('whoYouReachTitle')}</h2>
            <motion.div
              className="mt-5 space-y-3"
              initial="hidden"
              whileInView="visible"
              viewport={inViewConfig}
              variants={{
                hidden: {},
                visible: { transition: { staggerChildren: 0.05 } },
              }}
            >
              {audienceItems.map((item) => (
                <motion.div
                  key={item.titleKey}
                  variants={{
                    hidden: { opacity: 0, y: 18 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
                  }}
                  className="rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] p-4"
                >
                  <p className="font-display text-lg font-bold text-[var(--kc-primary)]">{t(item.titleKey)}</p>
                  <p className="mt-1 text-sm text-[var(--kc-text-variant)]">{t(item.bodyKey)}</p>
                </motion.div>
              ))}
            </motion.div>
          </motion.article>
        </section>

        <motion.section
          className="space-y-5 pb-4"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={inViewConfig}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        >
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={inViewConfig}
            transition={{ duration: 0.45, ease: 'easeOut' }}
          >
            <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-[var(--kc-text)] sm:text-3xl">
              {t('enquiryTitle')}
            </h2>
            <p className="mt-2 text-sm text-[var(--kc-text-variant)]">
              {t('enquiryIntro')}
            </p>
          </motion.div>
          <motion.form
            className="kc-card grid gap-4 p-6 sm:grid-cols-2 sm:p-7"
            onSubmit={onSubmit}
            initial={{ opacity: 0, scale: 0.98 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={inViewConfig}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={inViewConfig}
              transition={{ duration: 0.35, ease: 'easeOut' }}
            >
              <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
                {t('labelName')}
              </label>
              <input
                type="text"
                name="name"
                value={form.name}
                onChange={updateField('name')}
                placeholder={t('placeholderName')}
                required
                disabled={submitting || !!success}
                className="w-full rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] px-4 py-3 text-sm text-[var(--kc-text)] outline-none focus:border-[var(--kc-primary)] disabled:opacity-60"
              />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={inViewConfig}
              transition={{ duration: 0.35, ease: 'easeOut', delay: 0.03 }}
            >
              <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
                {t('labelCompany')}
              </label>
              <input
                type="text"
                name="company"
                value={form.company}
                onChange={updateField('company')}
                placeholder={t('placeholderCompany')}
                disabled={submitting || !!success}
                className="w-full rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] px-4 py-3 text-sm text-[var(--kc-text)] outline-none focus:border-[var(--kc-primary)] disabled:opacity-60"
              />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={inViewConfig}
              transition={{ duration: 0.35, ease: 'easeOut', delay: 0.06 }}
            >
              <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
                {t('labelEmail')}
              </label>
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={updateField('email')}
                placeholder={t('placeholderEmail')}
                required
                disabled={submitting || !!success}
                className="w-full rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] px-4 py-3 text-sm text-[var(--kc-text)] outline-none focus:border-[var(--kc-primary)] disabled:opacity-60"
              />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={inViewConfig}
              transition={{ duration: 0.35, ease: 'easeOut', delay: 0.09 }}
            >
              <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
                {t('labelPhone')}
              </label>
              <div
                className={`flex overflow-hidden rounded-xl border bg-[var(--kc-surface)] transition focus-within:border-[var(--kc-primary)] disabled:opacity-60 ${
                  phoneError
                    ? 'border-red-400 focus-within:ring-2 focus-within:ring-red-200'
                    : 'border-[var(--kc-outline)]'
                }`}
              >
                <span className="flex shrink-0 items-center border-r border-[var(--kc-outline)] bg-[color-mix(in_srgb,var(--kc-outline)_35%,var(--kc-surface))] px-4 py-3 text-sm font-medium text-[var(--kc-text-variant)]">
                  {BAHRAIN_COUNTRY_CODE}
                </span>
                <input
                  type="tel"
                  name="phone"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  value={form.phone}
                  onChange={updatePhone}
                  placeholder={t('placeholderPhone')}
                  maxLength={8}
                  disabled={submitting || !!success}
                  aria-invalid={phoneError ? 'true' : undefined}
                  aria-describedby={phoneError ? 'sponsorship-phone-error' : undefined}
                  className="min-w-0 flex-1 bg-transparent px-4 py-3 text-sm text-[var(--kc-text)] outline-none disabled:opacity-60"
                />
              </div>
              {phoneError ? (
                <p id="sponsorship-phone-error" className="mt-1.5 text-xs text-red-500" role="alert">
                  {phoneError}
                </p>
              ) : null}
            </motion.div>
            <motion.div
              className="sm:col-span-2"
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={inViewConfig}
              transition={{ duration: 0.35, ease: 'easeOut', delay: 0.12 }}
            >
              <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
                {t('labelSponsorshipGoal')}
              </label>
              <textarea
                name="sponsorshipGoal"
                rows={5}
                value={form.sponsorshipGoal}
                onChange={updateField('sponsorshipGoal')}
                placeholder={t('placeholderSponsorshipGoal')}
                required
                minLength={10}
                disabled={submitting || !!success}
                className="w-full rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] px-4 py-3 text-sm text-[var(--kc-text)] outline-none focus:border-[var(--kc-primary)] disabled:opacity-60"
              />
            </motion.div>
            <motion.div
              className="sm:col-span-2"
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={inViewConfig}
              transition={{ duration: 0.35, ease: 'easeOut', delay: 0.14 }}
            >
              <RecaptchaField
                ref={recaptchaRef}
                onChange={(token) => {
                  setCaptchaToken(token)
                  if (error) setError('')
                }}
                onExpired={() => setCaptchaToken(null)}
              />
            </motion.div>
            {error ? (
              <p className="sm:col-span-2 text-sm text-red-500" role="alert">
                {error}
              </p>
            ) : null}
            {success ? (
              <div
                className="sm:col-span-2 rounded-xl border border-[color-mix(in_srgb,var(--kc-primary)_35%,transparent)] bg-[color-mix(in_srgb,var(--kc-primary)_10%,transparent)] px-4 py-3 text-sm text-[var(--kc-text)]"
                role="status"
              >
                <p className="font-semibold leading-relaxed text-[var(--kc-primary)]">{success}</p>
              </div>
            ) : null}
            <motion.div
              className="sm:col-span-2"
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={inViewConfig}
              transition={{ duration: 0.35, ease: 'easeOut', delay: 0.15 }}
            >
              <PrimaryCTAButton
                type="submit"
                className="w-full justify-center text-center"
                disabled={submitDisabled}
              >
                {submitting ? t('submitting') : success ? t('enquirySubmitted') : t('submitEnquiry')}
              </PrimaryCTAButton>
            </motion.div>
          </motion.form>
        </motion.section>
      </motion.div>
    </motion.div>
  )
}

export default SponsorshipPage
