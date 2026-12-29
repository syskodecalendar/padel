import { Link, NavLink, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import PrimaryCTAButton from './buttons/PrimaryCTAButton'
import ProfileDropdown from './ProfileDropdown'
import logoImage from '../../assets/padel-logo-nobg.png'
import { useAuth } from '../../context/AuthContext.jsx'
import { getBookingEntryPath } from '../../utils/authReturnTo'

const navItems = [
  { to: '/', labelKey: 'home' },
  { to: '/booking', labelKey: 'booking', bookingEntry: true },
  { to: '/about', labelKey: 'about' },
  { to: '/sponsorship', labelKey: 'sponsorship' },
  { to: '/contact', labelKey: 'contact' },
]

function Header() {
  const { pathname } = useLocation()
  const { isLoggedIn, isAuthReady } = useAuth()
  const { t } = useTranslation(['nav', 'common'])
  const onAuthPage = pathname === '/auth'
  const bookingPath = getBookingEntryPath()

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--kc-outline)] bg-[var(--kc-surface)]/85 backdrop-blur-xl">
      <div className="section-shell flex h-20 items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3">
          <span className="relative flex h-14 w-24 items-center justify-center overflow-hidden rounded-xl bg-white sm:h-16 sm:w-28">
            <img
              src={logoImage}
              alt={t('common:clubName')}
              className="h-full w-full scale-90 object-contain object-center sm:scale-[0.88]"
            />
          </span>
        </Link>
        <nav className="hidden items-center gap-6 md:flex">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.bookingEntry ? bookingPath : item.to}
              className={({ isActive }) =>
                `font-display text-xs font-bold uppercase tracking-[0.2em] transition-colors ${
                  isActive ? 'text-[var(--kc-primary)]' : 'text-[var(--kc-text-variant)] hover:text-[var(--kc-text)]'
                }`
              }
            >
              {t(`nav:${item.labelKey}`)}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <PrimaryCTAButton to={bookingPath} className="px-4 py-2 text-[10px] sm:px-6">
            {t('common:bookNow')}
          </PrimaryCTAButton>
          {!isAuthReady ? (
            <span className="inline-block h-9 w-20 shrink-0 rounded-full bg-[var(--kc-surface-high)]" aria-hidden />
          ) : isLoggedIn ? (
            <ProfileDropdown />
          ) : onAuthPage ? null : (
            <NavLink
              to="/auth"
              className={({ isActive }) =>
                `rounded-full border px-4 py-2 text-[10px] font-bold uppercase tracking-[0.2em] transition-colors sm:px-5 ${
                  isActive
                    ? 'border-[var(--kc-primary)] bg-[color-mix(in_srgb,var(--kc-primary)_14%,transparent)] text-[var(--kc-primary-soft)]'
                    : 'border-[var(--kc-outline)] bg-[var(--kc-surface-low)] text-[var(--kc-text-variant)] hover:text-[var(--kc-text)]'
                }`
              }
            >
              {t('nav:login')}
            </NavLink>
          )}
        </div>
      </div>
    </header>
  )
}

export default Header
