import { NavLink, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import clubLogo from '../../assets/padel-logo-nobg.png'
import { CLUB_CONTACT } from '../../config/clubContact'
import { useAuth } from '../../context/AuthContext.jsx'
import { getBookingEntryPath } from '../../utils/authReturnTo'

function isFooterLinkActive(pathname, to) {
  if (to === '/') return pathname === '/'
  return pathname === to || pathname.startsWith(`${to}/`)
}

const footerLinks = [
  { to: '/', labelKey: 'home' },
  { to: '/booking', labelKey: 'bookACourt' },
  { to: '/about', labelKey: 'aboutClub' },
  { to: '/contact', labelKey: 'contact' },
  { to: '/terms', labelKey: 'termsRefund' },
  { to: '/auth', labelKey: 'loginRegister' },
]

function CinematicFooter() {
  const { pathname } = useLocation()
  const { isLoggedIn, isAuthReady } = useAuth()
  const { t } = useTranslation(['nav', 'common'])
  const showBookings = isAuthReady && isLoggedIn
  const bookingPath = getBookingEntryPath()
  const visibleFooterLinks = footerLinks.filter((item) => {
    if (item.to === '/auth' && showBookings) return false
    return !isFooterLinkActive(pathname, item.to)
  })

  return (
    <footer className="border-t border-[var(--kc-outline)] bg-[var(--kc-surface-low)] px-6 pb-10 pt-16">
      <div className="mx-auto grid w-full max-w-7xl gap-12 md:grid-cols-3">
        <div>
          <img
            src={clubLogo}
            alt={t('common:clubName')}
            className="h-16 w-auto max-w-[220px] rounded-xl object-contain object-start"
          />
          <p className="mt-4 max-w-xs text-sm text-[var(--kc-text-variant)]">
            {t('nav:footerTagline')}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-8 text-sm">
          <div>
            <p className="font-bold uppercase tracking-[0.14em] text-[var(--kc-text)]">{t('nav:quickLinks')}</p>
            <ul className="mt-3 space-y-2 text-[var(--kc-text-variant)]">
              {visibleFooterLinks.map((item) => (
                <li key={item.to}>
                  <NavLink
                    className="transition-colors hover:text-[var(--kc-text)]"
                    to={item.to === '/booking' ? bookingPath : item.to}
                  >
                    {t(`nav:${item.labelKey}`)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div>
          <p className="font-bold uppercase tracking-[0.14em] text-[var(--kc-text)]">{t('nav:needHelp')}</p>
          <p className="mt-3 text-sm text-[var(--kc-text-variant)]">
            {t('nav:footerHelp')}
          </p>
          <p className="mt-2 text-sm text-[var(--kc-text-variant)]">
            {t('common:whatsapp')}:{' '}
            <a
              href={CLUB_CONTACT.whatsapp.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--kc-primary)] hover:underline"
            >
              {CLUB_CONTACT.whatsapp.display}
            </a>
          </p>
          <p className="mt-1 text-sm text-[var(--kc-text-variant)]">
            {t('common:landline')}:{' '}
            <a href={`tel:${CLUB_CONTACT.landline.tel}`} className="text-[var(--kc-primary)] hover:underline">
              {CLUB_CONTACT.landline.display}
            </a>
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <NavLink
              className="rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface)] px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[var(--kc-text)] transition hover:border-[var(--kc-primary)]"
              to={bookingPath}
            >
              {t('common:bookNow')}
            </NavLink>
            {showBookings ? (
              <NavLink
                className="rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface)] px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[var(--kc-text)] transition hover:border-[var(--kc-primary)]"
                to="/booking-history"
              >
                {t('nav:viewBookings')}
              </NavLink>
            ) : null}
          </div>
        </div>
      </div>
      <div className="mx-auto mt-10 flex w-full max-w-7xl flex-col items-center justify-between gap-3 border-t border-[var(--kc-outline)] pt-6 text-xs text-[var(--kc-text-variant)] md:flex-row">
        <p>
          {t('common:copyright')} <br /> {t('common:designedBy')}{' '}
          <a href="https://syskode.com/" className="text-[var(--kc-primary)]" target="_blank" rel="noopener noreferrer">
            Syskode
          </a>
        </p>
        <div className="flex flex-wrap justify-center gap-4 sm:gap-6">
          {!isFooterLinkActive(pathname, '/terms') ? (
            <NavLink to="/terms" className="transition-colors hover:text-[var(--kc-text)]">
              {t('nav:termsRefundPolicy')}
            </NavLink>
          ) : null}
          {!isFooterLinkActive(pathname, '/contact') ? (
            <NavLink to="/contact" className="transition-colors hover:text-[var(--kc-text)]">
              {t('nav:contact')}
            </NavLink>
          ) : null}
        </div>
      </div>
    </footer>
  )
}

export default CinematicFooter
