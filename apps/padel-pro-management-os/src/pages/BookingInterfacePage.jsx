import BookingHeroStrip from '../components/booking-interface/BookingHeroStrip'
import BookingContainer from '../components/booking-flow/BookingContainer'
import { BookingProvider } from '../booking/context/BookingContext'
import SEO from '../components/shared/SEO'
import logoImage from '../assets/padel-logo-nobg.png'

function BookingInterfacePage() {
  const heroStripImage =
    'https://lh3.googleusercontent.com/aida-public/AB6AXuDEpnZD6T_ZqwMH0tttS7HGD3e40ruw2tnwqVb6bGzj1FpvsYHfvvv6rjmEJBpAaFYbmHr3c0dCn3qyPJaW008anpyAr9inyGZ-XidyVLEH2hvbnSfxM_NBz8qT9aSqRWRuK8KVe1k-IHpojNKI3nbzCpdqPNbUV3qtzbdG1uzTmRsmTEpr-0k8BajYh-9rOBmyjw3zDA5IZq1F8fdEPR3QWvLMaBI8hqrGls3fXUTCz9G5NWvb9Wze8h5XuJ-C_YGQlc7qo7f6Ow'

  return (
    <BookingProvider>
      <div className="bg-[var(--kc-surface)] text-[var(--kc-text)]">
        <SEO
          title="Book Padel Courts Online"
          description="Reserve your padel court by selecting date, time, duration, and court type. Instant booking flow for premium padel sessions."
          keywords="padel booking, online court reservation, indoor padel court, padel match scheduling, padel club booking"
          canonicalPath="/booking"
          image={logoImage}
        />
        <BookingHeroStrip image={heroStripImage} />
        <BookingContainer />
      </div>
    </BookingProvider>
  )
}

export default BookingInterfacePage
