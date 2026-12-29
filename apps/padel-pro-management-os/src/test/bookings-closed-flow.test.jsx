import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import StickyBookingBar from '../components/booking-flow/StickyBookingBar'
import { withI18n } from './i18nTestUtils.jsx'

const mockUseBooking = vi.fn()
const mockUseAuth = vi.fn()

vi.mock('../booking/context/BookingContext', () => ({
  useBooking: () => mockUseBooking(),
}))

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => mockUseAuth(),
}))

function renderBar(onConfirm) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    withI18n(
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <StickyBookingBar onConfirm={onConfirm} />
        </BrowserRouter>
      </QueryClientProvider>,
      'en',
    ),
  )
}

describe('StickyBookingBar confirm', () => {
  beforeEach(() => {
    mockUseAuth.mockReturnValue({ isAuthReady: true })
    mockUseBooking.mockReturnValue({
      state: {
        date: { dateLabel: '01 Jul 2026' },
        time: { label: '10:00 AM' },
        court: { name: 'Court A' },
        duration: { minutes: 60 },
        addons: {},
        totalPrice: 25,
      },
      bookableEquipment: [],
      isReadyToBook: true,
      quote: null,
    })
  })

  it('calls onConfirm when confirm booking is clicked', () => {
    const onConfirm = vi.fn()
    renderBar(onConfirm)

    fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }))

    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})
