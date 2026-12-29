import { NavLink } from 'react-router-dom'
import padelLogoImage from '../../../../apps/padel-pro-management-os/src/assets/padel-logo-removebg-preview.png'
import Button from './Button'
import Container from './Container'

const navItems = [
  { to: '/', label: 'Home' },
  { to: '/courts', label: 'Courts' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/sponsorship', label: 'Sponsorship' },
  { to: '/tournaments', label: 'Tournaments' },
]

function Header() {
  return (
    <header className="sticky top-0 z-40 bg-[var(--ptc-dark)] text-white">
      <Container className="flex h-16 items-center justify-between gap-4">
        <NavLink
          to="/"
          className="flex items-center justify-center"
        >
          <img src={padelLogoImage} alt="Padel Tour Club logo" className="h-14 w-14 object-contain" />
        </NavLink>
        <nav className="hidden items-center gap-7 md:flex">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `text-xs font-medium transition ${isActive ? 'text-[var(--ptc-accent)]' : 'text-zinc-300 hover:text-white'}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden items-center gap-4 md:flex">
          <NavLink to="/login" className="text-xs text-zinc-300 hover:text-white">
            Login
          </NavLink>
          <NavLink to="/booking">
            <Button className="px-4 py-2 text-xs">Book a Court</Button>
          </NavLink>
        </div>
      </Container>
    </header>
  )
}

export default Header
