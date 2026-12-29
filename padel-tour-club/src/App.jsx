import { Navigate, Route, Routes } from 'react-router-dom'
import SiteLayout from './layout/SiteLayout'
import CourtsPage from './pages/CourtsPage'
import BookingPage from './pages/BookingPage'
import AuthPage from './pages/AuthPage'
import HomePage from './pages/HomePage'
import PlaceholderPage from './pages/PlaceholderPage'
import PricingPage from './pages/PricingPage'

function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/booking" element={<BookingPage />} />
        <Route path="/courts" element={<CourtsPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/sponsorship" element={<PlaceholderPage title="Sponsorship" />} />
        <Route path="/tournaments" element={<PlaceholderPage title="Tournaments" />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default App
