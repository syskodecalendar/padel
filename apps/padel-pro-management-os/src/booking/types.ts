export type SlotState = 'available' | 'selected' | 'unavailable' | 'peak'

export type DateOption = {
  id: string
  label: string
  dayName: string
  dateLabel: string
  capacity: number
}

export type TimeSlot = {
  id: string
  label: string
  price?: number
  startTimeIso?: string
  state: Exclude<SlotState, 'selected'>
  left?: number
  popular?: boolean
}

export type DurationOption = {
  minutes: 60 | 90 | 120 | 150 | 180
  multiplier?: number
  courtsAvailableCount?: number
}

export type CourtTag = 'Indoor' | 'Outdoor' | 'Private' | 'Popular' | 'Premium'

export type Court = {
  id: string
  name: string
  image: string
  images: string[]
  tags: CourtTag[]
  surface: string
  lighting: string
  privacyCurtainsAvailable: boolean
  recommended?: boolean
  adjustment: number
}

export type BookableEquipment = {
  id: string
  code?: string
  name: string
  unitPrice: number
  salePackPrice: number
  salePackSize: number
  rentEnabled: boolean
  saleEnabled: boolean
  currencyCode: string
  maxQty: number
  maxSalePacks: number
  imageUrl?: string
}

export type BookingState = {
  date: DateOption | null
  time: TimeSlot | null
  /** Set when the user picks a duration; courts unlock only after this is non-null. */
  duration: DurationOption | null
  court: Court | null
  addons: Record<string, number>
  privacyCurtainsRequested: boolean
  totalPrice: number
}
