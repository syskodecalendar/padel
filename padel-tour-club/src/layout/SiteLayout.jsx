import { Outlet } from 'react-router-dom'
import Footer from '../components/shared/Footer'
import Header from '../components/shared/Header'
import ScrollToTop from '../components/routing/ScrollToTop'

function SiteLayout() {
  return (
    <div className="min-h-screen bg-[var(--ptc-bg)] text-[var(--ptc-text)]">
      <Header />
      <ScrollToTop />
      <main>
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}

export default SiteLayout
