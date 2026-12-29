import { render, screen, fireEvent } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { describe, expect, it, beforeEach } from 'vitest'
import Header from '../components/shared/Header.jsx'
import LanguageToggle from '../components/shared/LanguageToggle.jsx'
import { AuthProvider } from '../context/AuthContext.jsx'
import { withI18n, i18n, applyDocumentLocale } from './i18nTestUtils.jsx'
import { LOCALE_STORAGE_KEY } from '../i18n/constants.js'

function renderHeader(locale = 'en') {
  return render(
    withI18n(
      <BrowserRouter>
        <AuthProvider>
          <Header />
        </AuthProvider>
      </BrowserRouter>,
      locale,
    ),
  )
}

describe('Header i18n', () => {
  beforeEach(() => {
    localStorage.removeItem(LOCALE_STORAGE_KEY)
    applyDocumentLocale('en')
  })

  it('renders booking CTA in English', () => {
    renderHeader('en')
    expect(screen.getByRole('link', { name: /book now/i })).toBeInTheDocument()
  })

  it('renders booking CTA in Arabic', () => {
    renderHeader('ar')
    expect(screen.getByRole('link', { name: /احجز الآن/i })).toBeInTheDocument()
    expect(document.documentElement.dir).toBe('rtl')
  })
})

describe('LanguageToggle', () => {
  beforeEach(() => {
    localStorage.removeItem(LOCALE_STORAGE_KEY)
    void i18n.changeLanguage('en')
    applyDocumentLocale('en')
  })

  it('switches document direction when toggling to Arabic', () => {
    render(withI18n(<LanguageToggle />, 'en'))

    fireEvent.click(screen.getByRole('button', { name: /عربي/i }))

    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('ar')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ar')
  })
})
