import { describe, expect, it, beforeEach, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import BookingContainer from '../components/booking-flow/BookingContainer'
import { withI18n } from './i18nTestUtils.jsx'

const mockUseBooking = vi.fn()
const mockUseAuth = vi.fn()
const mockUseAppData = vi.fn()

vi.mock('../booking/context/BookingContext', () => ({
  useBooking: () => mockUseBooking(),
}))

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => mockUseAuth(),
}))

vi.mock('../context/AppDataContext.jsx', () => ({
  useAppData: () => mockUseAppData(),
}))

vi.mock('../api/client', () => ({
  bookingApi: {},
  benefitPaymentApi: {
    getAvailableProviders: vi.fn().mockResolvedValue({ providers: [] }),
  },
}))

vi.mock('../components/booking-flow/DateSelector', () => ({ default: () => null }))
vi.mock('../components/booking-flow/TimeSlotGrid', () => ({ default: () => null }))
vi.mock('../components/booking-flow/DurationSelector', () => ({ default: () => null }))
vi.mock('../components/booking-flow/CourtCardGrid', () => ({ default: () => null }))
vi.mock('../components/booking-flow/AddOnSelector', () => ({ default: () => null }))
vi.mock('../components/booking-flow/StickyBookingBar', () => ({ default: () => null }))

function bookingState(court) {
  return {
    isReadyToBook: Boolean(court),
    state: {
      date: { id: '2026-07-14', dateLabel: '14 Jul' },
      time: { id: '10:00', label: '10:00 AM' },
      duration: { minutes: 60 },
      court,
      addons: {},
      totalPrice: 25,
    },
    recentBooking: null,
    bookingHistory: [],
    confirmBooking: vi.fn(),
    refreshRecentBookingAfterPayment: vi.fn(),
    markRecentBookingConfirmed: vi.fn(),
    refreshAvailability: vi.fn(),
    resetBookingFlowAfterSuccess: vi.fn(),
    isSubmittingBooking: false,
    bookingError: '',
    bookableEquipment: [],
    quote: null,
  }
}

describe('Login modal after court selection', () => {
  beforeEach(() => {
    mockUseAuth.mockReturnValue({ isLoggedIn: false, isAuthReady: true })
    mockUseAppData.mockReturnValue({
      bookingsOpen: true,
      paymentOptions: {
        CASH_ON_ARRIVAL: true,
        BENEFIT_GATEWAY: true,
        BENEFIT_PAY: true,
        EAZY_GATEWAY: true,
        APPLE_PAY: true,
      },
    })
    mockUseBooking.mockReturnValue(bookingState({ id: 'court-1', name: 'Court A' }))
  })

  it('shows login modal when a court is selected while logged out', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      withI18n(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <BookingContainer />
          </MemoryRouter>
        </QueryClientProvider>,
        'en',
      ),
    )

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /log in to confirm/i })).toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /go to login/i })).toBeInTheDocument()
  })

  it('navigates to auth when Go to login is clicked', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      withI18n(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/booking']}>
            <Routes>
              <Route path="/booking" element={<BookingContainer />} />
              <Route path="/auth" element={<div>Auth page</div>} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
        'en',
      ),
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /go to login/i })).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('button', { name: /go to login/i }))
    await waitFor(() => {
      expect(screen.getByText('Auth page')).toBeInTheDocument()
    })
  })

  it('does not show login modal when logged in', async () => {
    mockUseAuth.mockReturnValue({ isLoggedIn: true, isAuthReady: true })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      withI18n(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <BookingContainer />
          </MemoryRouter>
        </QueryClientProvider>,
        'en',
      ),
    )

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /log in to confirm/i })).not.toBeInTheDocument()
    })
  })
})
