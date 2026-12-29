import { describe, expect, it } from 'vitest'
import { buildRecentBookingFromCheckoutResponse } from './checkoutRecentBooking'

describe('buildRecentBookingFromCheckoutResponse', () => {
  it('fills display fields from checkout draft and booking state', () => {
    const row = buildRecentBookingFromCheckoutResponse(
      {
        paymentId: 'pay-1',
        requiresPaymentCheckout: true,
        checkoutDraft: {
          startTime: '2026-06-01T15:00:00.000Z',
          durationMinutes: 90,
          totalAmount: 42.5
        }
      },
      {
        date: { id: '2026-06-01', dateLabel: '01 Jun 2026', capacity: 0 },
        time: { id: '15:00', label: '3:00 PM', startTimeIso: '2026-06-01T15:00:00.000Z', state: 'available' },
        duration: { minutes: 90, courtsAvailableCount: 1 },
        court: {
          id: 'c-1',
          name: 'Pearl Court',
          image: '',
          images: [],
          tags: ['Indoor'],
          surface: 'Artificial grass',
          lighting: 'LED',
          privacyCurtainsAvailable: false,
          adjustment: 0
        },
        addons: {},
        privacyCurtainsRequested: false,
        totalPrice: 42.5
      },
      {
        currencyCode: 'BHD',
        subtotalMinor: '3000',
        addonMinor: '1250',
        discountMinor: '0',
        totalMinor: '4250',
        totalAmount: 42.5,
        addonLines: [
          {
            equipmentId: 'eq-1',
            name: 'Racket rental',
            quantity: 2,
            unitRateMinor: '500',
            lineTotalMinor: '1250',
            availableQuantity: 5
          }
        ]
      }
    )

    expect(row.courtName).toBe('Pearl Court')
    expect(row.dateLabel).toBe('01 Jun 2026')
    expect(row.slotLabel).not.toBe('—')
    expect(row.durationMinutes).toBe(90)
    expect(row.totalAmount).toBe(42.5)
    expect(row.paymentStatus).toBe('Pending')
    expect(row.addonItems).toHaveLength(1)
    expect(row.addonItems[0].name).toBe('Racket rental')
  })
})
