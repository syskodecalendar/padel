import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import SEO from '../components/shared/SEO'
import logoImage from '../assets/padel-logo-nobg.png'
import { authApi } from '../api/client'
import { useAuth } from '../context/AuthContext.jsx'

const PROFILE_OTP_RESEND_COOLDOWN_SEC = 60

function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase()
}

function mapProfileApiError(error, t) {
  const code = error?.code ?? ''
  const message = error instanceof Error ? error.message : ''

  if (code === 'EMAIL_EXISTS') {
    return {
      title: t('errorEmailExistsTitle'),
      message: t('errorEmailExistsMessage'),
    }
  }
  if (code === 'EMAIL_UNCHANGED') {
    return {
      title: t('errorEmailUnchangedTitle'),
      message: t('errorEmailUnchangedMessage'),
    }
  }
  if (code === 'OTP_INVALID' || code === 'OTP_EXPIRED' || code === 'OTP_LOCKED') {
    return {
      title: t('errorOtpInvalidTitle'),
      message: message || t('errorOtpInvalidMessage'),
    }
  }
  if (code === 'OTP_RATE_LIMIT' || message.toLowerCase().includes('wait before')) {
    return {
      title: t('errorOtpRateLimitTitle'),
      message: message || t('errorOtpRateLimitMessage'),
    }
  }
  if (code === 'SESSION_EXPIRED' || code === 'INVALID_TOKEN') {
    return {
      title: t('errorSessionExpiredTitle'),
      message: t('errorSessionExpiredMessage'),
    }
  }

  return {
    title: t('errorProfileUpdateTitle'),
    message: message || t('errorProfileUpdateMessage'),
  }
}

function FeedbackModal({ modal, onClose, successLabel, errorEyebrow, successEyebrow }) {
  if (!modal) return null
  const isSuccess = modal.variant === 'success'

  return (
    <>
      <button
        type="button"
        onClick={onClose}
        className="fixed inset-0 z-[70] bg-[#1A1718]/45 backdrop-blur-sm"
        aria-label="Close dialog"
      />
      <div
        role={isSuccess ? 'dialog' : 'alertdialog'}
        aria-modal="true"
        aria-labelledby="feedback-modal-title"
        aria-describedby="feedback-modal-message"
        className="fixed left-1/2 top-1/2 z-[80] w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] p-6 shadow-[0_30px_90px_rgba(0,0,0,0.65)]"
      >
        <p className={`text-[10px] uppercase tracking-[0.25em] ${isSuccess ? 'text-[var(--kc-primary)]' : 'text-red-500'}`}>
          {modal.eyebrow ?? (isSuccess ? successEyebrow : errorEyebrow)}
        </p>
        <h3 id="feedback-modal-title" className="font-display mt-2 text-xl font-bold uppercase text-[var(--kc-text)] sm:text-2xl">
          {modal.title}
        </h3>
        <p id="feedback-modal-message" className="mt-2 text-sm text-[var(--kc-text-variant)]">
          {modal.message}
        </p>
        <div className="mt-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[var(--kc-primary)] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.2em] text-[var(--kc-text)]"
          >
            {successLabel}
          </button>
        </div>
      </div>
    </>
  )
}

function mapPasswordChangeApiError(error, t) {
  const code = error?.code ?? ''
  const message = error instanceof Error ? error.message : ''

  if (code === 'INVALID_PASSWORD') {
    return {
      title: t('errorIncorrectPasswordTitle'),
      message: t('errorIncorrectPasswordMessage'),
    }
  }
  if (code === 'PASSWORD_NOT_ENABLED') {
    return {
      title: t('errorPasswordUnavailableTitle'),
      message: t('errorPasswordUnavailableMessage'),
    }
  }
  if (code === 'RATE_LIMITED' || message.toLowerCase().includes('too many')) {
    return {
      title: t('errorTooManyAttemptsTitle'),
      message: t('errorTooManyAttemptsMessage'),
    }
  }
  if (code === 'VALIDATION_ERROR' || message.toLowerCase().includes('8 character')) {
    return {
      title: t('errorPasswordTooShortTitle'),
      message: t('errorPasswordTooShortMessage'),
    }
  }
  if (code === 'SESSION_EXPIRED' || code === 'INVALID_TOKEN') {
    return {
      title: t('errorSessionExpiredTitle'),
      message: t('errorSessionExpiredMessage'),
    }
  }

  return {
    title: t('errorPasswordUpdateTitle'),
    message: t('errorPasswordUpdateMessage'),
  }
}

function getPasswordStrengthError(password, t) {
  if (!password || password.length < 8 || !/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return t('errorPasswordStrength')
  }
  return ''
}

function IconEye({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
    </svg>
  )
}

function IconEyeOff({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
    </svg>
  )
}

function PasswordInput({ id, label, labelClass, inputClass, showPassword, onToggleShow, error, hideLabel, showLabel, ...inputProps }) {
  const errorId = error ? `${id}-error` : undefined

  return (
    <div>
      <label className={labelClass} htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={showPassword ? 'text' : 'password'}
          className={`${inputClass} pr-11${error ? ' border-red-500 focus:border-red-500' : ''}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          {...inputProps}
        />
        <button
          type="button"
          onClick={onToggleShow}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--kc-text-variant)] transition hover:text-[var(--kc-text)]"
          aria-label={showPassword ? hideLabel : showLabel}
          aria-pressed={showPassword}
        >
          {showPassword ? <IconEyeOff className="h-5 w-5" /> : <IconEye className="h-5 w-5" />}
        </button>
      </div>
      {error ? (
        <p id={errorId} className="mt-1.5 text-sm text-red-500" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function SettingsPage() {
  const { t } = useTranslation(['settings', 'auth'])
  const { login } = useAuth()
  const [profile, setProfile] = useState({
    fullName: 'Guest Player',
    email: 'player@example.com',
  })
  const [savedProfile, setSavedProfile] = useState({
    fullName: 'Guest Player',
    email: 'player@example.com',
  })
  const [passwords, setPasswords] = useState({
    current: '',
    next: '',
    confirm: '',
  })
  const [profileModal, setProfileModal] = useState(null)
  const [profileSubmitting, setProfileSubmitting] = useState(false)
  const [emailOtpStep, setEmailOtpStep] = useState(false)
  const [emailOtp, setEmailOtp] = useState('')
  const [resendingEmailOtp, setResendingEmailOtp] = useState(false)
  const [emailOtpResendSecondsLeft, setEmailOtpResendSecondsLeft] = useState(0)
  const [passwordErrors, setPasswordErrors] = useState({ current: '', next: '', confirm: '' })
  const [passwordSuccessModal, setPasswordSuccessModal] = useState(null)
  const [passwordErrorModal, setPasswordErrorModal] = useState(null)
  const [passwordSubmitting, setPasswordSubmitting] = useState(false)
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  function clearPasswordError(field) {
    setPasswordErrors((prev) => (prev[field] ? { ...prev, [field]: '' } : prev))
  }

  useEffect(() => {
    authApi.me()
      .then((payload) => {
        const user = payload?.user
        if (!user) return
        const nextProfile = {
          fullName: user.fullName ?? 'Guest Player',
          email: user.email ?? 'player@example.com',
        }
        setProfile(nextProfile)
        setSavedProfile(nextProfile)
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!emailOtpStep) {
      setEmailOtpResendSecondsLeft(0)
      return undefined
    }
    setEmailOtpResendSecondsLeft(PROFILE_OTP_RESEND_COOLDOWN_SEC)
    const timer = window.setInterval(() => {
      setEmailOtpResendSecondsLeft((seconds) => (seconds <= 1 ? 0 : seconds - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [emailOtpStep])

  useEffect(() => {
    if (normalizeEmail(profile.email) === normalizeEmail(savedProfile.email)) {
      setEmailOtpStep(false)
      setEmailOtp('')
    }
  }, [profile.email, savedProfile.email])

  async function handleResendEmailOtp() {
    if (emailOtpResendSecondsLeft > 0 || resendingEmailOtp) return
    setResendingEmailOtp(true)
    try {
      await authApi.emailChangeSendOtp({ newEmail: profile.email.trim() })
      setEmailOtpResendSecondsLeft(PROFILE_OTP_RESEND_COOLDOWN_SEC)
      setProfileModal({
        variant: 'success',
        eyebrow: t('successCodeResentEyebrow'),
        title: t('successCodeResentTitle'),
        message: t('successCodeResentMessage', { email: profile.email.trim() }),
      })
    } catch (error) {
      if (error?.retryAfterSeconds) {
        setEmailOtpResendSecondsLeft(error.retryAfterSeconds)
      }
      setProfileModal({
        variant: 'error',
        title: t('errorResendCodeTitle'),
        message: mapProfileApiError(error, t).message,
      })
    } finally {
      setResendingEmailOtp(false)
    }
  }

  async function handleProfileSubmit(event) {
    event.preventDefault()
    if (profileSubmitting) return

    const nextName = profile.fullName.trim()
    const nextEmail = profile.email.trim()
    const nameChanged = nextName !== savedProfile.fullName.trim()
    const emailChanged = normalizeEmail(nextEmail) !== normalizeEmail(savedProfile.email)

    if (!nameChanged && !emailChanged) {
      setProfileModal({
        variant: 'error',
        title: t('errorNoChangesTitle'),
        message: t('errorNoChangesMessage'),
      })
      return
    }

    if (!nextName) {
      setProfileModal({
        variant: 'error',
        title: t('errorNameRequiredTitle'),
        message: t('errorNameRequiredMessage'),
      })
      return
    }

    if (!nextEmail) {
      setProfileModal({
        variant: 'error',
        title: t('errorEmailRequiredTitle'),
        message: t('errorEmailRequiredMessage'),
      })
      return
    }

    setProfileSubmitting(true)

    try {
      if (emailChanged) {
        if (!emailOtpStep) {
          await authApi.emailChangeSendOtp({ newEmail: nextEmail })
          setEmailOtpStep(true)
          setEmailOtp('')
          setProfileModal({
            variant: 'success',
            eyebrow: t('successCodeSentEyebrow'),
            title: t('successCodeSentTitle'),
            message: t('successCodeSentMessage', { email: nextEmail }),
          })
          return
        }

        if (!/^\d{6}$/.test(emailOtp.trim())) {
          setProfileModal({
            variant: 'error',
            title: t('errorEnterOtpTitle'),
            message: t('errorEnterOtpMessage'),
          })
          return
        }

        const result = await authApi.emailChangeVerify({
          newEmail: nextEmail,
          code: emailOtp.trim(),
          fullName: nextName,
        })
        const user = result?.user
        if (!user) throw new Error('Profile update failed')
        const updated = { fullName: user.fullName, email: user.email }
        setProfile(updated)
        setSavedProfile(updated)
        setEmailOtpStep(false)
        setEmailOtp('')
        login(user)
        setProfileModal({
          variant: 'success',
          title: t('successProfileUpdatedTitle'),
          message: t('successProfileEmailVerifiedMessage'),
        })
        return
      }

      const result = await authApi.updateMe({
        fullName: nextName,
        email: savedProfile.email,
      })
      const user = result?.user
      if (!user) throw new Error('Profile update failed')
      const updated = { fullName: user.fullName, email: user.email }
      setProfile(updated)
      setSavedProfile(updated)
      login(user)
      setProfileModal({
        variant: 'success',
        title: t('successProfileUpdatedTitle'),
        message: t('successProfileSavedMessage'),
      })
    } catch (error) {
      setProfileModal({
        variant: 'error',
        ...mapProfileApiError(error, t),
      })
    } finally {
      setProfileSubmitting(false)
    }
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault()
    if (passwordSubmitting) return

    setPasswordSuccessModal(null)
    setPasswordErrorModal(null)

    const errors = { current: '', next: '', confirm: '' }

    if (!passwords.current.trim()) {
      errors.current = t('errorCurrentPasswordRequired')
    }

    if (!passwords.next) {
      errors.next = t('errorNewPasswordRequired')
    } else {
      const strengthError = getPasswordStrengthError(passwords.next, t)
      if (strengthError) {
        errors.next = strengthError
      }
    }

    if (!passwords.confirm) {
      errors.confirm = t('errorConfirmPasswordRequired')
    } else if (passwords.next !== passwords.confirm) {
      errors.confirm = t('errorPasswordsMismatch')
    }

    if (errors.current || errors.next || errors.confirm) {
      setPasswordErrors(errors)
      return
    }

    setPasswordErrors({ current: '', next: '', confirm: '' })
    setPasswordSubmitting(true)

    try {
      await authApi.changePassword({
        currentPassword: passwords.current,
        newPassword: passwords.next
      })
      setPasswordSuccessModal({
        title: t('successPasswordUpdatedTitle'),
        message: t('successPasswordUpdatedMessage'),
      })
      setPasswords({ current: '', next: '', confirm: '' })
    } catch (error) {
      setPasswordErrorModal(mapPasswordChangeApiError(error, t))
    } finally {
      setPasswordSubmitting(false)
    }
  }

  const inputClass =
    'w-full rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] px-4 py-3 text-sm text-[var(--kc-text)] outline-none focus:border-[var(--kc-primary)]'
  const labelClass = 'mb-2 block text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--kc-text-variant)]'

  return (
    <div className="py-10 sm:py-14">
      <SEO
        title={t('seoTitle')}
        description={t('seoDescription')}
        image={logoImage}
        noindex
      />

      <div className="section-shell space-y-8 sm:space-y-10">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[var(--kc-primary-soft)]">{t('eyebrow')}</p>
            <h1 className="mt-2 font-display text-3xl font-black uppercase tracking-tight text-[var(--kc-text)] sm:text-4xl">
              {t('title')}
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[var(--kc-text-variant)]">
              {t('intro')}
            </p>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
          <section className="kc-card p-6 sm:p-8">
            <h2 className="font-display text-xl font-bold uppercase tracking-tight text-[var(--kc-text)] sm:text-2xl">
              {t('profileDetailsTitle')}
            </h2>
            <p className="mt-2 text-sm text-[var(--kc-text-variant)]">{t('profileDetailsSubtitle')}</p>

            <form className="mt-8 space-y-5" onSubmit={handleProfileSubmit}>
              <div>
                <label className={labelClass} htmlFor="profile-name">
                  {t('labelFullName')}
                </label>
                <input
                  id="profile-name"
                  type="text"
                  autoComplete="name"
                  value={profile.fullName}
                  onChange={(e) => setProfile((p) => ({ ...p, fullName: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="profile-email">
                  {t('labelEmail')}
                </label>
                <input
                  id="profile-email"
                  type="email"
                  autoComplete="email"
                  value={profile.email}
                  onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
                  className={inputClass}
                />
                {emailOtpStep ? (
                  <div className="mt-4 space-y-3 rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] p-3">
                    <p className="text-xs text-[var(--kc-text-variant)]">
                      {t('emailOtpSent', { email: profile.email.trim() })}
                    </p>
                    <div>
                      <label className={labelClass} htmlFor="profile-email-otp">
                        {t('labelVerificationCode')}
                      </label>
                      <input
                        id="profile-email-otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={emailOtp}
                        onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className={inputClass}
                        placeholder={t('placeholderOtp')}
                      />
                    </div>
                    <div className="text-xs text-[var(--kc-text-variant)]">
                      {emailOtpResendSecondsLeft > 0 ? (
                        <p>{t('resendCodeIn', { seconds: emailOtpResendSecondsLeft })}</p>
                      ) : (
                        <button
                          type="button"
                          disabled={resendingEmailOtp}
                          onClick={handleResendEmailOtp}
                          className="font-semibold text-[var(--kc-primary)] disabled:opacity-60"
                        >
                          {resendingEmailOtp ? t('sending') : t('resendVerificationCode')}
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={profileSubmitting}
                className="w-full rounded-xl bg-[var(--kc-primary)] px-4 py-3 text-sm font-bold uppercase tracking-[0.14em] text-[var(--kc-text)] transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:px-8"
              >
                {profileSubmitting
                  ? t('saving')
                  : emailOtpStep
                    ? t('verifyAndSave')
                    : t('saveProfile')}
              </button>
            </form>
          </section>

          <section className="kc-card p-6 sm:p-8">
            <h2 className="font-display text-xl font-bold uppercase tracking-tight text-[var(--kc-text)] sm:text-2xl">
              {t('passwordTitle')}
            </h2>
            <p className="mt-2 text-sm text-[var(--kc-text-variant)]">{t('passwordSubtitle')}</p>

            <form className="mt-8 space-y-5" onSubmit={handlePasswordSubmit}>
              <PasswordInput
                id="pwd-current"
                label={t('labelCurrentPassword')}
                hideLabel={t('auth:ariaHidePassword')}
                showLabel={t('auth:ariaShowPassword')}
                labelClass={labelClass}
                inputClass={inputClass}
                showPassword={showCurrentPassword}
                onToggleShow={() => setShowCurrentPassword((v) => !v)}
                autoComplete="current-password"
                value={passwords.current}
                error={passwordErrors.current}
                onChange={(e) => {
                  clearPasswordError('current')
                  setPasswords((p) => ({ ...p, current: e.target.value }))
                }}
              />
              <PasswordInput
                id="pwd-new"
                label={t('labelNewPassword')}
                hideLabel={t('auth:ariaHidePassword')}
                showLabel={t('auth:ariaShowPassword')}
                labelClass={labelClass}
                inputClass={inputClass}
                showPassword={showNewPassword}
                onToggleShow={() => setShowNewPassword((v) => !v)}
                autoComplete="new-password"
                minLength={8}
                value={passwords.next}
                error={passwordErrors.next}
                onChange={(e) => {
                  clearPasswordError('next')
                  setPasswords((p) => ({ ...p, next: e.target.value }))
                }}
                placeholder={t('placeholderMinEight')}
              />
              <PasswordInput
                id="pwd-confirm"
                label={t('labelConfirmNewPassword')}
                hideLabel={t('auth:ariaHidePassword')}
                showLabel={t('auth:ariaShowPassword')}
                labelClass={labelClass}
                inputClass={inputClass}
                showPassword={showConfirmPassword}
                onToggleShow={() => setShowConfirmPassword((v) => !v)}
                autoComplete="new-password"
                minLength={8}
                value={passwords.confirm}
                error={passwordErrors.confirm}
                onChange={(e) => {
                  clearPasswordError('confirm')
                  setPasswords((p) => ({ ...p, confirm: e.target.value }))
                }}
                placeholder={t('placeholderMinEight')}
              />

              <button
                type="submit"
                disabled={passwordSubmitting}
                className="w-full rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface-high)] px-4 py-3 text-sm font-bold uppercase tracking-[0.14em] text-[var(--kc-text)] transition hover:border-[var(--kc-primary)] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:px-8"
              >
                {passwordSubmitting ? t('updating') : t('updatePassword')}
              </button>
            </form>
          </section>
        </div>
      </div>

      <FeedbackModal
        modal={profileModal}
        onClose={() => setProfileModal(null)}
        successLabel={t('modalDone')}
        successEyebrow={t('modalSuccess')}
        errorEyebrow={t('modalError')}
      />
      <FeedbackModal
        modal={passwordSuccessModal ? { variant: 'success', ...passwordSuccessModal } : null}
        onClose={() => setPasswordSuccessModal(null)}
        successLabel={t('modalDone')}
        successEyebrow={t('modalSuccess')}
        errorEyebrow={t('modalError')}
      />
      <FeedbackModal
        modal={passwordErrorModal ? {
          variant: 'error',
          eyebrow: t('modalPasswordUpdateFailed'),
          title: passwordErrorModal.title,
          message: passwordErrorModal.message,
        } : null}
        onClose={() => setPasswordErrorModal(null)}
        successLabel={t('modalGotIt')}
        successEyebrow={t('modalSuccess')}
        errorEyebrow={t('modalError')}
      />
    </div>
  )
}

export default SettingsPage
