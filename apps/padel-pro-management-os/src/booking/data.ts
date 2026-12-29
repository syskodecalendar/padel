import type { Court, DateOption, DurationOption, TimeSlot } from './types'
import { addDaysToDateKey, CLUB_TIMEZONE, todayDateKey } from '../utils/bookingSlotTime'

/** One slot per hour: 12:00 AM … 11:00 PM (24 slots). */
function hourLabel12(hour24: number): string {
  if (hour24 === 0) return '12:00 AM'
  if (hour24 < 12) return `${hour24}:00 AM`
  if (hour24 === 12) return '12:00 PM'
  return `${hour24 - 12}:00 PM`
}

function buildHourlyTimeSlots(): TimeSlot[] {
  return Array.from({ length: 24 }, (_, h) => {
    const id = `${String(h).padStart(2, '0')}:00`
    const label = hourLabel12(h)
    let state: TimeSlot['state'] = 'available'
    if (h >= 0 && h <= 5) state = 'unavailable'
    const price = 20 + Math.round((h % 12) * 1.8 + (h >= 12 ? 8 : 0))
    const slot: TimeSlot = { id, label, price, state }
    if (h === 12) slot.popular = true
    if (h === 14) slot.left = 2
    return slot
  })
}

export const TIME_SLOTS: TimeSlot[] = buildHourlyTimeSlots()

/** Inclusive day count from today through the same calendar day 3 months ahead. */
function daysInComingMonths(months = 3): number {
  const today = todayDateKey(CLUB_TIMEZONE)
  const [year, month, day] = today.split('-').map(Number)
  const start = Date.UTC(year, month - 1, day)
  const end = Date.UTC(year, month - 1 + months, day)
  return Math.round((end - start) / 86_400_000) + 1
}

const DATE_RANGE_DAYS = daysInComingMonths(3)

function buildDateOptions(rangeDays = DATE_RANGE_DAYS): DateOption[] {
  const today = todayDateKey(CLUB_TIMEZONE)
  const dayFormatter = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: CLUB_TIMEZONE
  })
  const dateFormatter = new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    timeZone: CLUB_TIMEZONE
  })

  return Array.from({ length: rangeDays }, (_, offset) => {
    const id = addDaysToDateKey(today, offset, CLUB_TIMEZONE)
    const probe = new Date(`${id}T12:00:00.000Z`)
    return {
      id,
      label: offset === 0 ? 'Today' : dayFormatter.format(probe),
      dayName: dayFormatter.format(probe),
      dateLabel: dateFormatter.format(probe),
      capacity: 0,
    }
  })
}

export const DATE_OPTIONS: DateOption[] = buildDateOptions()

export const DURATION_OPTIONS: DurationOption[] = [
  { minutes: 60, multiplier: 1 },
  { minutes: 90, multiplier: 1.25 },
  { minutes: 120, multiplier: 1.5 },
  { minutes: 150, multiplier: 1.75 },
  { minutes: 180, multiplier: 2 },
]

const COURT_SEED = [
  {
    id: 'center',
    name: 'Center Court',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuD_1QxFI0MBrPiVpLMjtBah0RVAANqcUClUIAFT12h6Q8NcVE7JzHGMbSRLkoTyIG1jJOBQSU9xbJabQs1aAueX4VXoumsV0LZD5t12n4_uzYRwdGP9FZOFTdMHhJJ1fU0Xaj3lPuHgrKMKH_n5NCHCgN1SXQ5YbIvQRcq3V2chLqPCdJlYdwElwGHaDPqPIW75lS22W4AApoKeI75OQhRAuMpHhedJ-a7VujjMheAR5tSt7SX2FPtmAJCVH-CJJ79C2ZErIKzybA',
    tags: ['Indoor', 'Popular'],
    surface: 'Mondo Pro Turf',
    lighting: 'High-key LED',
    recommended: true,
    adjustment: 6,
  },
  {
    id: 'sky02',
    name: 'Sky Arena 02',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBlr6A4095IBnSfjSie31LPBSo1w4uPxJ_C8jSC4dItUGby9qn9l4thrZEOvX7Jb5TSzlJjIh5PlyAZ--zpaU77aJ2osSIUtyFI0KjJh9TlJ595PGYGkK76_ljZipTCGrZd5r5rgqM5itCOdtCSUp5OO-A5jKZP9_njHk_ebNOrnz5IBelFXd0Cdsu1OaP4IP2nf8_LJ30ljCSqzup7fP7ya2fX-CbquNiyKc72ya66nvhAac60xptSLeAPwBWduoZENrTIfXb-jA',
    tags: ['Outdoor', 'Premium'],
    surface: 'Weatherproof Pro Flex',
    lighting: 'Sunset adaptive',
    adjustment: 10,
  },
  {
    id: 'vault03',
    name: 'The Vault 03',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuCNbjXLlNHiX29msd_k7WNyJSG6mNXigAUtUGz7FSaMIHblv-31sl-E4lEZ4ImzdYp02q1zg1sj3r0MKdGdUB7Bzc4Qr9B-mVpIAXVVJsQ3abuhw-Ja-TEqu0BW4PvUXQYTbqBS66pDN54TQydWy4ObyzH2wF5hKrUEAu3lqhhPVZcjWFhqXadNlrgZUdlAVzNHXPwMiKnCExvHiDZsIA9ffUzugUKBsUq38s3ULjnv7J3otFH-_3B0Ey657qk8eF0Fk9Gzma6zRw',
    tags: ['Indoor', 'Private'],
    surface: 'Tournament Blue',
    lighting: 'Shadowless arena',
    adjustment: 4,
  },
  {
    id: 'sunrise04',
    name: 'Sunrise Court 04',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDEpnZD6T_ZqwMH0tttS7HGD3e40ruw2tnwqVb6bGzj1FpvsYHfvvv6rjmEJBpAaFYbmHr3c0dCn3qyPJaW008anpyAr9inyGZ-XidyVLEH2hvbnSfxM_NBz8qT9aSqRWRuK8KVe1k-IHpojNKI3nbzCpdqPNbUV3qtzbdG1uzTmRsmTEpr-0k8BajYh-9rOBmyjw3zDA5IZq1F8fdEPR3QWvLMaBI8hqrGls3fXUTCz9G5NWvb9Wze8h5XuJ-C_YGQlc7qo7f6Ow',
    tags: ['Outdoor', 'Popular'],
    surface: 'Hybrid Turf',
    lighting: 'Daylight adaptive',
    adjustment: 5,
  },
  {
    id: 'arena05',
    name: 'Arena 05',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBlr6A4095IBnSfjSie31LPBSo1w4uPxJ_C8jSC4dItUGby9qn9l4thrZEOvX7Jb5TSzlJjIh5PlyAZ--zpaU77aJ2osSIUtyFI0KjJh9TlJ595PGYGkK76_ljZipTCGrZd5r5rgqM5itCOdtCSUp5OO-A5jKZP9_njHk_ebNOrnz5IBelFXd0Cdsu1OaP4IP2nf8_LJ30ljCSqzup7fP7ya2fX-CbquNiyKc72ya66nvhAac60xptSLeAPwBWduoZENrTIfXb-jA',
    tags: ['Indoor', 'Premium'],
    surface: 'Pro Cushion',
    lighting: 'Tournament LED',
    adjustment: 8,
  },
  {
    id: 'club06',
    name: 'Club Court 06',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuCNbjXLlNHiX29msd_k7WNyJSG6mNXigAUtUGz7FSaMIHblv-31sl-E4lEZ4ImzdYp02q1zg1sj3r0MKdGdUB7Bzc4Qr9B-mVpIAXVVJsQ3abuhw-Ja-TEqu0BW4PvUXQYTbqBS66pDN54TQydWy4ObyzH2wF5hKrUEAu3lqhhPVZcjWFhqXadNlrgZUdlAVzNHXPwMiKnCExvHiDZsIA9ffUzugUKBsUq38s3ULjnv7J3otFH-_3B0Ey657qk8eF0Fk9Gzma6zRw',
    tags: ['Indoor', 'Private'],
    surface: 'Comfort Blue',
    lighting: 'Balanced arena',
    adjustment: 3,
  },
]

export const COURTS: Court[] = COURT_SEED.map((court) => ({
  ...court,
  images: [court.image],
  privacyCurtainsAvailable: false,
}))

export type AddonFulfillment = 'RENT' | 'SALE'

export type AddonItemPayload = {
  equipmentId: string
  quantity: number
  fulfillmentType: AddonFulfillment
}

export function addonQtyKey(equipmentId: string, type: AddonFulfillment) {
  return `${equipmentId}::${type}`
}

export function parseAddonQtyKey(key: string): { equipmentId: string; fulfillmentType: AddonFulfillment } {
  if (key.includes('::')) {
    const [equipmentId, type] = key.split('::')
    return { equipmentId, fulfillmentType: type === 'SALE' ? 'SALE' : 'RENT' }
  }
  return { equipmentId: key, fulfillmentType: 'RENT' }
}

export function addonItemsForApi(addons: Record<string, number>): AddonItemPayload[] {
  return Object.entries(addons)
    .filter(([, qty]) => qty > 0)
    .map(([key, quantity]) => {
      const parsed = parseAddonQtyKey(key)
      return {
        equipmentId: parsed.equipmentId,
        quantity,
        fulfillmentType: parsed.fulfillmentType
      }
    })
    .filter((row) => row.equipmentId)
}
