import { Link } from 'react-router-dom'
import logoImage from '../../assets/padel-logo-nobg.png'
import { getBookingEntryPath } from '../../utils/authReturnTo'

function Footer() {
  return (
    <footer className="border-t border-[var(--kc-outline)] bg-[var(--kc-surface)] py-10">
      <div className="section-shell flex flex-col items-center justify-between gap-6 md:flex-row">
        <div className="rounded-lg bg-white px-2 py-1 shadow-sm">
          <img src={logoImage} alt="Padel Tour Club" className="h-8 w-auto object-contain sm:h-9" />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-4 text-[10px] uppercase tracking-[0.2em] text-[var(--kc-text-variant)] sm:gap-6">
          <Link to={getBookingEntryPath()}>Booking</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/contact">Contact</Link>
        </div>
        <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">
          Engineered for performance
        </p>
      </div>
    </footer>
  )
}

export default Footer
