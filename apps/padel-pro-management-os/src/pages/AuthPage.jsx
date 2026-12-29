import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext.jsx'
import SEO from '../components/shared/SEO'
import logoImage from '../assets/padel-logo-nobg.png'
import padelCourtImage from '../assets/padel-court.png'
import { authApi } from '../api/client'
import {
  DEFAULT_PHONE_COUNTRY_CODE,
  PHONE_COUNTRY_CODES,
  formatPhoneE164,
  getPhoneValidationError,
  sanitizePhoneLocalNumber,
} from '../utils/phoneCountryCodes'
import { resolveReturnToFromLocation } from '../utils/authReturnTo'

function IconMail({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  )
}

function IconLock({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
    </svg>
  )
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

function PasswordVisibilityToggle({ show, onToggle }) {
  const { t } = useTranslation('auth')
  return (
    <button
      type="button"
      onClick={onToggle}
      className="shrink-0 rounded-lg p-1 text-neutral-400 transition hover:bg-neutral-200/80 hover:text-neutral-600"
      aria-label={show ? t('ariaHidePassword') : t('ariaShowPassword')}
    >
      {show ? <IconEyeOff className="h-5 w-5" /> : <IconEye className="h-5 w-5" />}
    </button>
  )
}

function IconPhone({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
    </svg>
  )
}

const MODES = {
  login: 'login',
  register: 'register',
  registerOtp: 'register-otp',
  registerPassword: 'register-password',
  forgot: 'forgot',
  forgotOtp: 'forgot-otp',
  forgotPassword: 'forgot-password',
}

const REGISTER_OTP_RESEND_COOLDOWN_SEC = 60

const INITIAL_PASSWORD_VISIBLE = {
  password: false,
  confirmPassword: false,
  newPassword: false,
  confirmNewPassword: false,
}

function isEmailExistsError(error) {
  const code = String(error?.code ?? '')
  const message = String(error?.message ?? '').toLowerCase()
  return (
    code === 'EMAIL_EXISTS'
    || message.includes('already exists')
    || message.includes('already in use')
    || message.includes('already registered')
  )
}

function AuthPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation('auth')
  const { login, isLoggedIn, isAuthReady } = useAuth()
  const returnTo = resolveReturnToFromLocation(location)

  if (isAuthReady && isLoggedIn) {
    return <Navigate to={returnTo} replace />
  }
  const [mode, setMode] = useState(MODES.login)
  const [passwordVisible, setPasswordVisible] = useState(INITIAL_PASSWORD_VISIBLE)
  const [staySignedIn, setStaySignedIn] = useState(true)
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    otp: '',
    newPassword: '',
    confirmNewPassword: '',
  })
  const [phoneCountryCode, setPhoneCountryCode] = useState(DEFAULT_PHONE_COUNTRY_CODE)
  const [phoneLocal, setPhoneLocal] = useState('')
  const [registrationToken, setRegistrationToken] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [status, setStatus] = useState('')
  const [emailExistsHint, setEmailExistsHint] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [resendingOtp, setResendingOtp] = useState(false)
  const [otpResendSecondsLeft, setOtpResendSecondsLeft] = useState(0)
  const [otpCooldownKey, setOtpCooldownKey] = useState(0)

  useEffect(() => {
    if (mode !== MODES.registerOtp && mode !== MODES.forgotOtp) {
      setOtpResendSecondsLeft(0)
      return undefined
    }

    setOtpResendSecondsLeft(REGISTER_OTP_RESEND_COOLDOWN_SEC)
    const interval = window.setInterval(() => {
      setOtpResendSecondsLeft((seconds) => (seconds <= 1 ? 0 : seconds - 1))
    }, 1000)

    return () => window.clearInterval(interval)
  }, [mode, otpCooldownKey])

  const switchMode = (next, { preserveEmail = '', preserveRegister = false, preserveForgot = false } = {}) => {
    setMode(next)
    setStatus('')
    setEmailExistsHint(false)
    setPasswordVisible(INITIAL_PASSWORD_VISIBLE)
    if (!preserveRegister) {
      setPhoneCountryCode(DEFAULT_PHONE_COUNTRY_CODE)
      setPhoneLocal('')
      setRegistrationToken('')
    }
    if (!preserveForgot) {
      setResetToken('')
    }
    setForm({
      fullName: preserveRegister ? form.fullName : '',
      email: preserveEmail || (preserveRegister ? form.email : '') || (preserveForgot ? form.email : ''),
      password: '',
      confirmPassword: '',
      otp: (preserveRegister && next === MODES.registerOtp) || (preserveForgot && next === MODES.forgotOtp) ? form.otp : '',
      newPassword: '',
      confirmNewPassword: '',
    })
  }

  const getRegisterPhone = () => formatPhoneE164(phoneCountryCode, phoneLocal)

  const togglePasswordVisible = (field) => {
    setPasswordVisible((prev) => ({ ...prev, [field]: !prev[field] }))
  }

  const handleResendRegisterOtp = async () => {
    if (otpResendSecondsLeft > 0 || resendingOtp) return

    setResendingOtp(true)
    setEmailExistsHint(false)
    try {
      await authApi.registerResendOtp({
        email: form.email,
        fullName: form.fullName,
        phone: getRegisterPhone(),
      })
      setStatus(t('statusOtpResent'))
      setOtpCooldownKey((key) => key + 1)
    } catch (error) {
      if (error?.retryAfterSeconds > 0) {
        setOtpResendSecondsLeft(error.retryAfterSeconds)
      }
      if (isEmailExistsError(error)) {
        setEmailExistsHint(true)
      }
      setStatus(error.message ?? t('errorResendFailed'))
    } finally {
      setResendingOtp(false)
    }
  }

  const handleResendForgotOtp = async () => {
    if (otpResendSecondsLeft > 0 || resendingOtp) return

    setResendingOtp(true)
    setEmailExistsHint(false)
    try {
      await authApi.forgotPasswordSendOtp(form.email)
      setStatus(t('statusResetOtpResent'))
      setOtpCooldownKey((key) => key + 1)
    } catch (error) {
      if (error?.retryAfterSeconds > 0) {
        setOtpResendSecondsLeft(error.retryAfterSeconds)
      }
      setStatus(error.message ?? t('errorResendFailed'))
    } finally {
      setResendingOtp(false)
    }
  }

  const onSubmit = async (event) => {
    event.preventDefault()
    setStatus('')
    setSubmitting(true)
    try {
      if (mode === MODES.login) {
        const payload = await authApi.login(form.email, form.password)
        login(payload?.user ?? { email: form.email, fullName: 'Member', role: 'MEMBER' })
        navigate(returnTo, { replace: true })
        return
      }

      if (mode === MODES.register) {
        const phoneError = getPhoneValidationError(phoneCountryCode, phoneLocal)
        if (phoneError) {
          const phoneMessage =
            phoneError === 'Enter your phone number.' ? t('errorPhoneRequired')
            : phoneError === 'Phone number is too short.' ? t('errorPhoneTooShort')
            : phoneError === 'Select a valid country code.' ? t('errorInvalidCountryCode')
            : phoneError
          throw new Error(phoneMessage)
        }
        await authApi.registerSendOtp({
          email: form.email,
          fullName: form.fullName,
          phone: getRegisterPhone(),
        })
        setStatus(t('statusCheckEmail'))
        setOtpCooldownKey((key) => key + 1)
        setMode(MODES.registerOtp)
        return
      }

      if (mode === MODES.registerOtp) {
        if (!/^\d{6}$/.test(form.otp.trim())) throw new Error(t('errorOtpSixDigits'))
        const verifyPayload = await authApi.registerVerifyOtp({
          email: form.email,
          code: form.otp.trim(),
        })
        if (!verifyPayload?.registrationToken) {
          throw new Error(t('errorVerifyEmailFailed'))
        }
        setRegistrationToken(verifyPayload.registrationToken)
        setStatus(t('statusEmailVerified'))
        setMode(MODES.registerPassword)
        return
      }

      if (mode === MODES.registerPassword) {
        if (!registrationToken) throw new Error(t('errorRegistrationExpired'))
        if (form.password !== form.confirmPassword) throw new Error(t('errorPasswordsMismatch'))
        if (form.password.length < 8) throw new Error(t('errorPasswordMinLength'))
        const completePayload = await authApi.registerComplete({
          registrationToken,
          password: form.password,
        })
        login(completePayload?.user ?? { email: form.email, fullName: form.fullName, role: 'MEMBER' })
        setStatus(t('statusAccountCreated'))
        navigate(returnTo, { replace: true })
        return
      }

      if (mode === MODES.forgot) {
        await authApi.forgotPasswordSendOtp(form.email)
        setStatus(t('statusResetSent'))
        setOtpCooldownKey((key) => key + 1)
        setMode(MODES.forgotOtp)
        return
      }

      if (mode === MODES.forgotOtp) {
        if (!/^\d{6}$/.test(form.otp.trim())) throw new Error(t('errorOtpSixDigits'))
        const verifyPayload = await authApi.forgotPasswordVerifyOtp({
          email: form.email,
          code: form.otp.trim(),
        })
        if (!verifyPayload?.resetToken) {
          throw new Error(t('errorVerifyCodeFailed'))
        }
        setResetToken(verifyPayload.resetToken)
        setStatus(t('statusCodeVerified'))
        setMode(MODES.forgotPassword)
        return
      }

      if (mode === MODES.forgotPassword) {
        if (!resetToken) throw new Error(t('errorResetExpired'))
        if (form.newPassword !== form.confirmNewPassword) throw new Error(t('errorPasswordsMismatch'))
        if (form.newPassword.length < 8) throw new Error(t('errorPasswordMinLength'))
        await authApi.resetPasswordComplete({
          resetToken,
          newPassword: form.newPassword,
        })
        setStatus(t('statusPasswordUpdated'))
        switchMode(MODES.login, { preserveEmail: form.email })
        setForm((p) => ({ ...p, email: form.email, password: form.newPassword, otp: '', newPassword: '', confirmNewPassword: '' }))
        return
      }
    } catch (error) {
      if (isEmailExistsError(error) && (
        mode === MODES.register
        || mode === MODES.registerOtp
        || mode === MODES.registerPassword
      )) {
        setEmailExistsHint(true)
        setStatus(error.message ?? t('errorEmailExists'))
      } else {
        setEmailExistsHint(false)
        setStatus(error.message ?? t('errorGeneric'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const inputShell =
    'flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-100/80 px-4 py-3 transition focus-within:border-[var(--kc-primary)] focus-within:ring-2 focus-within:ring-[color-mix(in_srgb,var(--kc-primary)_25%,transparent)]'

  const isRegisterFlow = mode === MODES.register || mode === MODES.registerOtp || mode === MODES.registerPassword
  const isForgotFlow = mode === MODES.forgot || mode === MODES.forgotOtp || mode === MODES.forgotPassword
  const registerStep =
    mode === MODES.register ? 1 : mode === MODES.registerOtp ? 1 : mode === MODES.registerPassword ? 2 : null
  const forgotStep =
    mode === MODES.forgot ? 1 : mode === MODES.forgotOtp ? 1 : mode === MODES.forgotPassword ? 2 : null
  const activeFlowStep = registerStep ?? forgotStep
  const flowStepLabels = isRegisterFlow
    ? [t('stepVerifyEmail'), t('stepSetPassword')]
    : [t('stepVerifyCode'), t('stepNewPassword')]

  const title =
    mode === MODES.login
      ? t('titleWelcomeBack')
      : isRegisterFlow
        ? t('titleCreateAccount')
        : t('titleResetPassword')

  const subtitle =
    mode === MODES.login
      ? t('subtitleLogin')
      : mode === MODES.register
        ? t('subtitleRegisterStep1')
        : mode === MODES.registerOtp
          ? t('subtitleRegisterOtp', { email: form.email || t('subtitleEmailFallback') })
          : mode === MODES.registerPassword
            ? t('subtitleRegisterPassword')
            : mode === MODES.forgot
              ? t('subtitleForgotStep1')
              : mode === MODES.forgotOtp
                ? t('subtitleForgotOtp', { email: form.email || t('subtitleEmailFallback') })
                : mode === MODES.forgotPassword
                  ? t('subtitleForgotPassword')
                  : t('subtitleForgotFallback')

  const showRegisterFields = mode === MODES.register
  const showRegisterOtpOnly = mode === MODES.registerOtp
  const showRegisterPasswordFields = mode === MODES.registerPassword
  const showForgotOtpOnly = mode === MODES.forgotOtp
  const showForgotPasswordFields = mode === MODES.forgotPassword
  const showLoginPassword = mode === MODES.login
  const showEmailField = mode === MODES.login || mode === MODES.forgot || mode === MODES.register
  const showOtpField = mode === MODES.registerOtp || mode === MODES.forgotOtp
  const showNewPasswordFields = mode === MODES.forgotPassword

  return (
    <div className="flex min-h-[calc(100dvh-5rem)] w-full flex-col lg:flex-row">
      <SEO
        title={t('seoTitle')}
        description={t('seoDescription')}
        canonicalPath="/auth"
        image={logoImage}
      />

      <aside className="relative flex min-h-[320px] w-full flex-col justify-end overflow-hidden lg:min-h-0 lg:w-[58%] lg:max-w-none">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${padelCourtImage})` }}
          role="img"
          aria-label={t('ariaCourtImage')}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/30" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 to-transparent" />

        <div className="relative z-10 p-6 sm:p-8 lg:p-10">
          <span className="inline-block rounded-full bg-black/50 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--kc-primary)] ring-1 ring-white/10 backdrop-blur-sm">
            {t('asideBadge')}
          </span>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
            {t('asideTitle')}
          </h1>
          <div className="mt-4 flex gap-4">
            <span className="w-1 shrink-0 rounded-full bg-[var(--kc-primary)]" aria-hidden />
            <p className="max-w-lg text-sm leading-relaxed text-white/90 sm:text-base">
              {t('asideDescription')}
            </p>
          </div>
        </div>
      </aside>

      <section className="flex w-full flex-1 flex-col justify-center bg-[#f7f7f5] px-6 py-10 sm:px-10 lg:w-[42%] lg:px-12 lg:py-14">
        <div className="mx-auto w-full max-w-md">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#0f2744] sm:text-3xl">{title}</h2>
          <p className="mt-2 text-sm text-neutral-600">{subtitle}</p>

          {activeFlowStep ? (
            <div className="mt-4 flex items-center gap-2" aria-label={t('stepOfTwo', { step: activeFlowStep })}>
              {[1, 2].map((step) => (
                <div key={step} className="flex flex-1 items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      activeFlowStep >= step
                        ? 'bg-[#0f2744] text-white'
                        : 'bg-neutral-200 text-neutral-500'
                    }`}
                  >
                    {step}
                  </span>
                  <span className={`hidden text-xs font-medium sm:inline ${activeFlowStep >= step ? 'text-[#0f2744]' : 'text-neutral-400'}`}>
                    {flowStepLabels[step - 1]}
                  </span>
                  {step === 1 ? <span className="h-px flex-1 bg-neutral-200" aria-hidden /> : null}
                </div>
              ))}
            </div>
          ) : null}

          <form className="mt-8 space-y-5" onSubmit={onSubmit}>
            {showRegisterFields ? (
              <div>
                <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                  {t('labelFullName')}
                </label>
                <div className={inputShell}>
                  <input
                    type="text"
                    placeholder={t('placeholderFullName')}
                    required
                    autoComplete="name"
                    value={form.fullName}
                    onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                    className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 outline-none"
                  />
                </div>
              </div>
            ) : null}

            {showRegisterFields ? (
              <div>
                <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                  {t('labelPhoneNumber')}
                </label>
                <div className={inputShell}>
                  <IconPhone className="h-5 w-5 shrink-0 text-neutral-400" />
                  <select
                    value={phoneCountryCode}
                    onChange={(e) => setPhoneCountryCode(e.target.value)}
                    aria-label={t('ariaCountryCode')}
                    className="max-w-[9.5rem] shrink-0 cursor-pointer border-r border-neutral-200 bg-transparent pr-2 text-sm text-neutral-900 outline-none"
                  >
                    {PHONE_COUNTRY_CODES.map((entry) => (
                      <option key={entry.code} value={entry.code}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    placeholder={t('placeholderPhoneNumber')}
                    required
                    autoComplete="tel-national"
                    inputMode="numeric"
                    value={phoneLocal}
                    onChange={(e) => setPhoneLocal(sanitizePhoneLocalNumber(e.target.value))}
                    className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 outline-none"
                  />
                </div>
              </div>
            ) : null}

            {showEmailField ? (
              <div>
                <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                  {t('labelEmailAddress')}
                </label>
                <div className={inputShell}>
                  <IconMail className="h-5 w-5 shrink-0 text-neutral-400" />
                  <input
                    type="email"
                    placeholder={t('placeholderEmail')}
                    required
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 outline-none"
                  />
                </div>
              </div>
            ) : null}

            {showOtpField ? (
              <div>
                <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                  {t('labelVerificationCode')}
                </label>
                <div className={inputShell}>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    placeholder={t('placeholderOtp')}
                    required
                    autoComplete="one-time-code"
                    value={form.otp}
                    onChange={(e) => setForm((p) => ({ ...p, otp: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                    className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 outline-none tracking-[0.3em]"
                  />
                </div>
              </div>
            ) : null}

            {showRegisterOtpOnly ? (
              <div className="text-center text-xs text-neutral-500">
                {otpResendSecondsLeft > 0 ? (
                  <p>{t('resendCodeIn', { seconds: otpResendSecondsLeft })}</p>
                ) : (
                  <button
                    type="button"
                    disabled={resendingOtp}
                    onClick={handleResendRegisterOtp}
                    className="font-semibold text-[var(--kc-primary)] hover:underline disabled:opacity-60"
                  >
                    {resendingOtp ? t('sending') : t('resendVerificationCode')}
                  </button>
                )}
              </div>
            ) : null}

            {showForgotOtpOnly ? (
              <div className="text-center text-xs text-neutral-500">
                {otpResendSecondsLeft > 0 ? (
                  <p>{t('resendCodeIn', { seconds: otpResendSecondsLeft })}</p>
                ) : (
                  <button
                    type="button"
                    disabled={resendingOtp}
                    onClick={handleResendForgotOtp}
                    className="font-semibold text-[var(--kc-primary)] hover:underline disabled:opacity-60"
                  >
                    {resendingOtp ? t('sending') : t('resendResetCode')}
                  </button>
                )}
              </div>
            ) : null}

            {showLoginPassword ? (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-500">{t('labelPassword')}</label>
                  {mode === MODES.login ? (
                    <button
                      type="button"
                      className="text-xs font-medium text-[var(--kc-primary)] hover:underline"
                      onClick={() => switchMode(MODES.forgot)}
                    >
                      {t('forgotPassword')}
                    </button>
                  ) : null}
                </div>
                <div className={inputShell}>
                  <IconLock className="h-5 w-5 shrink-0 text-neutral-400" />
                  <input
                    type={passwordVisible.password ? 'text' : 'password'}
                    placeholder={t('placeholderPassword')}
                    required
                    autoComplete="current-password"
                    value={form.password}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 outline-none"
                  />
                  <PasswordVisibilityToggle
                    show={passwordVisible.password}
                    onToggle={() => togglePasswordVisible('password')}
                  />
                </div>
              </div>
            ) : null}

            {showRegisterPasswordFields ? (
              <>
                <div>
                  <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                    {t('labelPassword')}
                  </label>
                  <div className={inputShell}>
                    <IconLock className="h-5 w-5 shrink-0 text-neutral-400" />
                    <input
                      type={passwordVisible.password ? 'text' : 'password'}
                      placeholder={t('placeholderCreatePassword')}
                      minLength={8}
                      required
                      autoComplete="new-password"
                      value={form.password}
                      onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                      className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 outline-none"
                    />
                    <PasswordVisibilityToggle
                      show={passwordVisible.password}
                      onToggle={() => togglePasswordVisible('password')}
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                    {t('labelConfirmPassword')}
                  </label>
                  <div className={inputShell}>
                    <IconLock className="h-5 w-5 shrink-0 text-neutral-400" />
                    <input
                      type={passwordVisible.confirmPassword ? 'text' : 'password'}
                      placeholder={t('placeholderConfirmPassword')}
                      minLength={8}
                      required
                      autoComplete="new-password"
                      value={form.confirmPassword}
                      onChange={(e) => setForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                      className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 outline-none"
                    />
                    <PasswordVisibilityToggle
                      show={passwordVisible.confirmPassword}
                      onToggle={() => togglePasswordVisible('confirmPassword')}
                    />
                  </div>
                </div>
              </>
            ) : null}

            {showNewPasswordFields ? (
              <>
                <div>
                  <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                    {t('labelNewPassword')}
                  </label>
                  <div className={inputShell}>
                    <IconLock className="h-5 w-5 shrink-0 text-neutral-400" />
                    <input
                      type={passwordVisible.newPassword ? 'text' : 'password'}
                      placeholder={t('placeholderNewPassword')}
                      minLength={8}
                      required
                      autoComplete="new-password"
                      value={form.newPassword}
                      onChange={(e) => setForm((p) => ({ ...p, newPassword: e.target.value }))}
                      className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 outline-none"
                    />
                    <PasswordVisibilityToggle
                      show={passwordVisible.newPassword}
                      onToggle={() => togglePasswordVisible('newPassword')}
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                    {t('labelConfirmNewPassword')}
                  </label>
                  <div className={inputShell}>
                    <IconLock className="h-5 w-5 shrink-0 text-neutral-400" />
                    <input
                      type={passwordVisible.confirmNewPassword ? 'text' : 'password'}
                      placeholder={t('placeholderConfirmNewPassword')}
                      minLength={8}
                      required
                      autoComplete="new-password"
                      value={form.confirmNewPassword}
                      onChange={(e) => setForm((p) => ({ ...p, confirmNewPassword: e.target.value }))}
                      className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 outline-none"
                    />
                    <PasswordVisibilityToggle
                      show={passwordVisible.confirmNewPassword}
                      onToggle={() => togglePasswordVisible('confirmNewPassword')}
                    />
                  </div>
                </div>
              </>
            ) : null}

            {mode === MODES.login ? (
              <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-700">
                <input
                  type="checkbox"
                  checked={staySignedIn}
                  onChange={(e) => setStaySignedIn(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-300 text-[#2563eb] focus:ring-[#2563eb]"
                />
                {t('staySignedIn')}
              </label>
            ) : null}

            {status ? (
              <div
                className={`text-xs ${status.toLowerCase().includes('success') || status.toLowerCase().includes('verified') || status.includes('sent') || status.includes('Check') || status.includes('updated') ? 'text-emerald-600' : 'text-red-600'}`}
                role="status"
              >
                <p>{status}</p>
                {emailExistsHint ? (
                  <button
                    type="button"
                    className="mt-1 font-semibold text-[var(--kc-primary)] hover:underline"
                    onClick={() => switchMode(MODES.login, { preserveEmail: form.email })}
                  >
                    {t('logInWithEmailInstead')}
                  </button>
                ) : null}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f2744] px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#143352] disabled:opacity-60"
            >
              {submitting
                ? t('pleaseWait')
                : mode === MODES.login
                  ? t('loginToAccount')
                  : mode === MODES.register
                    ? t('sendVerificationCode')
                    : mode === MODES.registerOtp
                      ? t('verifyEmail')
                      : mode === MODES.registerPassword
                        ? t('createAccount')
                        : mode === MODES.forgot
                          ? t('sendResetCode')
                          : mode === MODES.forgotOtp
                            ? t('verifyCode')
                            : mode === MODES.forgotPassword
                              ? t('updatePassword')
                              : t('continue')}
            </button>

            {mode === MODES.registerOtp ? (
              <button
                type="button"
                className="w-full text-center text-xs text-neutral-500 hover:text-[var(--kc-primary)]"
                onClick={() => switchMode(MODES.register, { preserveRegister: true })}
              >
                {t('back')}
              </button>
            ) : null}

            {mode === MODES.forgotOtp ? (
              <button
                type="button"
                className="w-full text-center text-xs text-neutral-500 hover:text-[var(--kc-primary)]"
                onClick={() => switchMode(MODES.forgot, { preserveForgot: true })}
              >
                {t('back')}
              </button>
            ) : null}
          </form>

          <p className="mt-8 text-center text-sm text-neutral-600">
            {mode === MODES.login || isForgotFlow ? (
              <>
                {t('newToClub')}{' '}
                <button
                  type="button"
                  className="font-semibold text-[var(--kc-primary)] hover:underline"
                  onClick={() => switchMode(MODES.register)}
                >
                  {t('register')}
                </button>
              </>
            ) : (
              <>
                {t('alreadyMember')}{' '}
                <button
                  type="button"
                  className="font-semibold text-[var(--kc-primary)] hover:underline"
                  onClick={() => switchMode(MODES.login)}
                >
                  {t('login')}
                </button>
              </>
            )}
          </p>
        </div>
      </section>
    </div>
  )
}

export default AuthPage
