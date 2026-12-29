import { Navigate, Route, Routes } from 'react-router-dom'
import ScrollToTop from './components/routing/ScrollToTop'
import CinematicFooter from './components/cinematic-homepage/CinematicFooter'
import Header from './components/shared/Header'
import SEO from './components/shared/SEO'
import logoImage from './assets/padel-logo-nobg.png'
import BookingInterfacePage from './pages/BookingInterfacePage'
import LetsPadelCinematicPage from './pages/LetsPadelCinematicPage'
import SponsorshipPage from './pages/SponsorshipPage'
import AboutPage from './pages/AboutPage'
import AuthPage from './pages/AuthPage'
import SettingsPage from './pages/SettingsPage'
import BookingHistoryPage from './pages/BookingHistoryPage'
import PaymentReturnPage from './pages/PaymentReturnPage'
import ContactPage from './pages/ContactPage'
import TermsPage from './pages/TermsPage'

function App() {
  return (
    <div className="min-h-screen bg-[var(--kc-surface)] text-[var(--kc-text)]">
      <SEO
        title="Padel Court Booking and Premium Club"
        description="Discover premium padel courts and book your next game with easy date, time, duration, and court selection."
        image={logoImage}
      />
      <Header />
      <ScrollToTop />
      <main>
        <Routes>
          <Route path="/" element={<LetsPadelCinematicPage />} />
          <Route path="/booking" element={<BookingInterfacePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/sponsorship" element={<SponsorshipPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/booking-history" element={<BookingHistoryPage />} />
          <Route path="/booking/payment/return" element={<PaymentReturnPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <CinematicFooter />
    </div>
  )
}

export default App
