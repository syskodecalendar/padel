import courtPhotoImage from '../assets/court-photo-ChoATy2v.jpeg'
import courtsAerialImage from '../assets/courts-aerial-DRNP8ot0.jpg'
import heroPadelActionImage from '../assets/hero-padel-action-DADzMDyo.jpg'

function hourLabel12(hour24) {
  if (hour24 === 0) return '12:00 AM'
  if (hour24 < 12) return `${hour24}:00 AM`
  if (hour24 === 12) return '12:00 PM'
  return `${hour24 - 12}:00 PM`
}

function buildHourlyTimeSlots() {
  return Array.from({ length: 24 }, (_, h) => {
    const id = `s${String(h).padStart(2, '0')}`
    const label = hourLabel12(h)
    let state = 'available'
    if (h >= 0 && h <= 5) state = 'unavailable'
    else if (h >= 17 && h <= 19) state = 'peak'
    const price = 20 + Math.round((h % 12) * 1.8 + (h >= 12 ? 8 : 0))
    const slot = { id, label, price, state }
    if (h === 12) slot.popular = true
    if (h === 14) slot.left = 2
    return slot
  })
}

export const DATE_OPTIONS = [
  { id: 'today', label: 'Today', dayName: 'Sun', dateLabel: '24 Oct', capacity: 0.85 },
  { id: 'd1', label: 'Mon', dayName: 'Mon', dateLabel: '25 Oct', capacity: 0.55 },
  { id: 'd2', label: 'Tue', dayName: 'Tue', dateLabel: '26 Oct', capacity: 0.2 },
  { id: 'd3', label: 'Wed', dayName: 'Wed', dateLabel: '27 Oct', capacity: 0.7 },
  { id: 'd4', label: 'Thu', dayName: 'Thu', dateLabel: '28 Oct', capacity: 0.9 },
]

export const TIME_SLOTS = buildHourlyTimeSlots()

export const DURATION_OPTIONS = [
  { minutes: 60, multiplier: 1 },
  { minutes: 90, multiplier: 1.25 },
  { minutes: 120, multiplier: 1.5 },
]

export const COURTS = [
  {
    id: 'center',
    name: 'Center Court',
    image: courtPhotoImage,
    tags: ['Indoor', 'Popular'],
    surface: 'Mondo Pro Turf',
    lighting: 'High-key LED',
    recommended: true,
    adjustment: 6,
  },
  {
    id: 'sky02',
    name: 'Sky Arena 02',
    image: courtsAerialImage,
    tags: ['Outdoor', 'Premium'],
    surface: 'Weatherproof Pro Flex',
    lighting: 'Sunset adaptive',
    adjustment: 10,
  },
  {
    id: 'vault03',
    name: 'The Vault 03',
    image: heroPadelActionImage,
    tags: ['Indoor', 'Private'],
    surface: 'Tournament Blue',
    lighting: 'Shadowless arena',
    adjustment: 4,
  },
]

export const ADDONS = [{ id: 'racket', label: 'Racket', price: 5 }]
