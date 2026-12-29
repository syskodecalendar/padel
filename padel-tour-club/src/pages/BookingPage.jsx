import heroPadelActionImage from '../assets/hero-padel-action-DADzMDyo.jpg'
import { BookingProvider } from '../booking/context/BookingContext'
import BookingContainer from '../components/booking-flow/BookingContainer'
import Container from '../components/shared/Container'

function BookingPage() {
  return (
    <BookingProvider>
      <section className="relative overflow-hidden py-16 text-white">
        <img
          src={heroPadelActionImage}
          alt="Booking hero"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(13,17,27,0.78),rgba(13,17,27,0.85))]" />
        <Container className="relative">
          <p className="text-[10px] uppercase tracking-[0.25em] text-orange-200">Padel Tour Club</p>
          <h1 className="font-display mt-2 text-4xl font-bold md:text-6xl">Book Your Court</h1>
          <p className="mt-3 max-w-xl text-sm text-zinc-200 md:text-base">
            Select court, date, slot, and add-ons with live pricing and instant confirmation.
          </p>
        </Container>
      </section>
      <section className="bg-[var(--ptc-bg)] text-[var(--ptc-text)]">
        <BookingContainer />
      </section>
    </BookingProvider>
  )
}

export default BookingPage
