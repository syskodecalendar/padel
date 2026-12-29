import { I18nextProvider } from 'react-i18next'
import i18n from '../i18n/index.js'
import { applyDocumentLocale } from '../i18n/constants.js'

export function withI18n(ui, locale = 'en') {
  void i18n.changeLanguage(locale)
  applyDocumentLocale(locale)
  return <I18nextProvider i18n={i18n}>{ui}</I18nextProvider>
}

export { i18n, applyDocumentLocale }
