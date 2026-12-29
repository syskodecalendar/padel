export const BAHRAIN_COUNTRY_CODE = '+973'

const BAHRAIN_LOCAL_PATTERN = /^[1376]\d{7}$/

export function sanitizeBahrainLocalPhone(value) {
  return String(value ?? '').replace(/\D/g, '').slice(0, 8)
}

export function isValidBahrainLocalPhone(digits) {
  return BAHRAIN_LOCAL_PATTERN.test(digits)
}

export function getBahrainPhoneValidationError(digits) {
  const local = sanitizeBahrainLocalPhone(digits)
  if (!local) return null
  if (local.length < 8) return 'Enter an 8-digit Bahrain number.'
  if (!isValidBahrainLocalPhone(local)) {
    return 'Use a valid Bahrain mobile or landline number.'
  }
  return null
}

export function formatBahrainPhoneE164(localDigits) {
  const local = sanitizeBahrainLocalPhone(localDigits)
  if (!local) return null
  return `${BAHRAIN_COUNTRY_CODE}${local}`
}
