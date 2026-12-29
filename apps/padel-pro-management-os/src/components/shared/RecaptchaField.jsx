import { forwardRef } from 'react'
import ReCAPTCHA from 'react-google-recaptcha'
import { isRecaptchaConfigured, RECAPTCHA_SITE_KEY } from '../../config/recaptcha'

const RecaptchaField = forwardRef(function RecaptchaField(
  { onChange, onExpired, className = '' },
  ref
) {
  if (!isRecaptchaConfigured) {
    return (
      <p
        className={`text-center text-xs text-[var(--kc-text-variant)] ${className}`}
        role="status"
      >
        CAPTCHA is not configured for this environment.
      </p>
    )
  }

  return (
    <div className={`flex justify-center ${className}`}>
      <ReCAPTCHA
        ref={ref}
        sitekey={RECAPTCHA_SITE_KEY}
        onChange={onChange}
        onExpired={onExpired}
      />
    </div>
  )
})

export default RecaptchaField
