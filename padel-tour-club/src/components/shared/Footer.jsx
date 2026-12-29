import Container from './Container'
import padelLogoImage from '../../../../apps/padel-pro-management-os/src/assets/padel-logo-removebg-preview.png'

function Footer() {
  return (
    <footer className="bg-[var(--ptc-dark)] py-14 text-zinc-400">
      <Container>
        <div className="grid gap-10 border-b border-zinc-700/50 pb-8 md:grid-cols-4">
          <div>
            <img src={padelLogoImage} alt="Padel Tour Club logo" className="h-14 w-14 object-contain" />
            <p className="mt-4 text-xs leading-5">Premium padel courts and world-class facilities for players of all levels.</p>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold text-white">Quick Links</p>
            <ul className="space-y-1 text-xs">
              <li>Home</li>
              <li>Courts</li>
              <li>Pricing</li>
              <li>Tournaments</li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold text-white">Contact</p>
            <ul className="space-y-1 text-xs">
              <li>info@padeltourclub.com</li>
              <li>+973 3312 4567</li>
              <li>Ummalhassam, Bahrain</li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold text-white">Hours</p>
            <ul className="space-y-1 text-xs">
              <li>Mon-Fri: 6:00 AM - 11:00 PM</li>
              <li>Sat-Sun: 7:00 AM - 11:00 PM</li>
            </ul>
          </div>
        </div>
        <p className="pt-6 text-center text-[11px] text-zinc-500">© 2026 PadelTour Club. All rights reserved.</p>
      </Container>
    </footer>
  )
}

export default Footer
