import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  sanitizeReturnTo,
  buildAuthHref,
  getBookingEntryPath,
  resolveReturnToFromLocation,
} from '../utils/authReturnTo.js'
import {
  readBookingDraft,
  writeBookingDraft,
  clearBookingDraft,
  BOOKING_DRAFT_TTL_MS,
} from '../booking/bookingDraftStorage'
import BookingInterfacePage from '../pages/BookingInterfacePage.jsx'
import { AuthProvider } from '../context/AuthContext.jsx'
import { AppDataProvider } from '../context/AppDataContext.jsx'
import { withI18n } from './i18nTestUtils.jsx'
import { authApi } from '../api/client.js'

vi.mock('../api/client.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      me: vi.fn(),
      logout: vi.fn().mockResolvedValue(undefined),
    },
  }
})

describe('authReturnTo helpers', () => {
  it('sanitizes allowed paths and rejects unsafe values', () => {
    expect(sanitizeReturnTo('/booking')).toBe('/booking')
    expect(sanitizeReturnTo('/booking-history')).toBe('/booking-history')
    expect(sanitizeReturnTo('/booking?x=1')).toBe('/booking')
    expect(sanitizeReturnTo('https://evil.com')).toBeNull()
    expect(sanitizeReturnTo('//evil.com')).toBeNull()
    expect(sanitizeReturnTo('/settings')).toBeNull()
    expect(sanitizeReturnTo(null)).toBeNull()
  })

  it('builds auth href and booking entry path', () => {
    expect(buildAuthHref('/booking')).toBe('/auth?returnTo=%2Fbooking')
    expect(getBookingEntryPath()).toBe('/booking')
  })

  it('resolves returnTo from state or query', () => {
    expect(resolveReturnToFromLocation({ state: { returnTo: '/booking' }, search: '' })).toBe('/booking')
    expect(resolveReturnToFromLocation({ search: '?returnTo=%2Fbooking' })).toBe('/booking')
    expect(resolveReturnToFromLocation({ search: '?returnTo=https://evil.com' })).toBe('/')
    expect(resolveReturnToFromLocation({})).toBe('/')
  })
})

describe('bookingDraftStorage', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  afterEach(() => {
    sessionStorage.clear()
  })

  it('writes and reads a draft', () => {
    writeBookingDraft({
      dateId: '2026-07-14',
      timeId: '10:00',
      startTimeIso: '2026-07-14T07:00:00.000Z',
      durationMinutes: 60,
      courtId: 'court-1',
      addons: { eq1: 1 },
    })
    const draft = readBookingDraft()
    expect(draft?.dateId).toBe('2026-07-14')
    expect(draft?.timeId).toBe('10:00')
    expect(draft?.courtId).toBe('court-1')
    expect(draft?.addons).toEqual({ eq1: 1 })
    expect(draft?.expiresAt).toBeGreaterThan(Date.now())
  })

  it('clears expired drafts', () => {
    const now = Date.now()
    writeBookingDraft(
      {
        dateId: '2026-07-14',
        timeId: null,
        startTimeIso: null,
        durationMinutes: null,
        courtId: null,
        addons: {},
      },
      now - BOOKING_DRAFT_TTL_MS - 1000,
    )
    const raw = JSON.parse(sessionStorage.getItem('padel-pro-booking-draft'))
    raw.expiresAt = now - 1
    sessionStorage.setItem('padel-pro-booking-draft', JSON.stringify(raw))
    expect(readBookingDraft(now)).toBeNull()
  })

  it('clears draft on clearBookingDraft', () => {
    writeBookingDraft({
      dateId: '2026-07-14',
      timeId: null,
      startTimeIso: null,
      durationMinutes: null,
      courtId: null,
      addons: {},
    })
    clearBookingDraft()
    expect(readBookingDraft()).toBeNull()
  })
})

describe('Booking page access', () => {
  beforeEach(() => {
    authApi.me.mockReset()
    sessionStorage.clear()
    localStorage.clear()
  })

  function renderBookingRoute() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(
      withI18n(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/booking']}>
            <AuthProvider>
              <AppDataProvider>
                <Routes>
                  <Route path="/booking" element={<BookingInterfacePage />} />
                  <Route path="/auth" element={<div>Auth page</div>} />
                </Routes>
              </AppDataProvider>
            </AuthProvider>
          </MemoryRouter>
        </QueryClientProvider>,
        'en',
      ),
    )
  }

  it('allows unauthenticated users to open /booking', async () => {
    authApi.me.mockResolvedValue({ user: null })
    renderBookingRoute()
    await waitFor(() => {
      expect(screen.queryByText('Auth page')).not.toBeInTheDocument()
    })
  })
})
