import { useEffect, useRef, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext.jsx'

const links = [
  { to: '/settings', labelKey: 'myProfile' },
  { to: '/booking-history', labelKey: 'myBookings' },
]

function ProfileDropdown() {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const { t } = useTranslation(['nav', 'common'])
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  function handleLogout() {
    setOpen(false)
    logout()
    navigate('/', { replace: true })
  }

  useEffect(() => {
    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) setOpen(false)
    }
    if (open) document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  const triggerClasses =
    'flex h-10 items-center gap-2 rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] px-2.5 py-1.5 text-[var(--kc-text)] transition hover:border-[var(--kc-primary)] hover:text-[var(--kc-text)] sm:px-3'

  const panelClasses =
    'absolute end-0 top-[calc(100%+6px)] z-[60] min-w-[220px] rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] py-2 shadow-[0_16px_48px_rgba(0,0,0,0.35)]'

  const linkClasses = ({ isActive }) =>
    `block px-4 py-2.5 text-sm font-medium transition-colors ${
      isActive ? 'bg-[color-mix(in_srgb,var(--kc-primary)_12%,transparent)] text-[var(--kc-primary)]' : 'text-[var(--kc-text)] hover:bg-[var(--kc-surface-high)]'
    }`

  const avatarIcon = (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--kc-primary)_22%,transparent)] text-[var(--kc-primary)]">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    </span>
  )

  return (
    <>
      <div className="relative md:hidden" ref={containerRef}>
        <button type="button" aria-expanded={open} aria-haspopup="menu" className={triggerClasses} onClick={() => setOpen((v) => !v)}>
          {avatarIcon}
          <span className="sr-only">{t('common:profileMenu')}</span>
        </button>
        {open ? (
          <nav className={panelClasses} role="menu">
            {links.map((item) => (
              <NavLink key={item.to} to={item.to} className={linkClasses} onClick={() => setOpen(false)}>
                {t(`nav:${item.labelKey}`)}
              </NavLink>
            ))}
            <div className="mt-1 border-t border-[var(--kc-outline)] pt-1">
              <button
                type="button"
                role="menuitem"
                className="block w-full px-4 py-2.5 text-start text-sm font-medium text-red-400 transition-colors hover:bg-[var(--kc-surface-high)] hover:text-red-300"
                onClick={handleLogout}
              >
                {t('common:logOut')}
              </button>
            </div>
          </nav>
        ) : null}
      </div>

      <div className="group relative hidden md:block">
        <button type="button" className={triggerClasses} aria-haspopup="menu" aria-expanded="false">
          {avatarIcon}
          <span className="hidden text-[10px] font-bold uppercase tracking-[0.14em] lg:inline">{t('common:profile')}</span>
        </button>
        <nav
          className={`${panelClasses} invisible opacity-0 transition-[opacity,visibility] duration-150 group-hover:visible group-hover:opacity-100`}
          role="menu"
        >
          {links.map((item) => (
            <NavLink key={item.to} to={item.to} className={linkClasses}>
              {t(`nav:${item.labelKey}`)}
            </NavLink>
          ))}
          <div className="mt-1 border-t border-[var(--kc-outline)] pt-1">
            <button
              type="button"
              role="menuitem"
              className="block w-full px-4 py-2.5 text-start text-sm font-medium text-red-400 transition-colors hover:bg-[var(--kc-surface-high)] hover:text-red-300"
              onClick={handleLogout}
            >
              {t('common:logOut')}
            </button>
          </div>
        </nav>
      </div>
    </>
  )
}

export default ProfileDropdown
