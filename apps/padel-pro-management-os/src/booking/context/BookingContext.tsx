import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { addonItemsForApi, addonQtyKey, COURTS, DATE_OPTIONS } from '../data'
import { createIdempotencyKey } from '../../utils/createIdempotencyKey'
import { formatClubDateFromIso, formatClubSlotRangeFromIso } from '../../utils/time'
import { authApi, bookingApi, formatApiError, getFileContentUrl } from '../../api/client'
import { isMockMode } from '../../config/runtime'
import { useAuth } from '../../context/AuthContext.jsx'
import { useAppData } from '../../context/AppDataContext.jsx'
import type { BookableEquipment, BookingState, Court, DateOption, DurationOption, TimeSlot } from '../types'
import { buildRecentBookingFromCheckoutResponse } from '../checkoutRecentBooking'
import { clearBookingDraft, readBookingDraft, writeBookingDraft } from '../bookingDraftStorage'

type BookingAddonLine = {
  equipmentId: string
  name: string
  quantity: number
  unitRateMinor: string
  lineTotalMinor: string
  availableQuantity: number
  fulfillmentType?: string
  packSize?: number
}

type AppliedOffer = {
  id: string
  title: string
  discountType: string
  discountValueMinor?: string
  discountPercentBps?: number
  discountMinor?: string
}

type AddonAvailabilityRow = {
  equipmentId: string
  name: string
  availableQuantity: number
  availableRentQuantity?: number
  availableSalePacks?: number
  rentEnabled?: boolean
  saleEnabled?: boolean
  salePackSize?: number
  reservedInWindow?: number
  quantityTotal?: number
  sessionRateMinor?: string
  currencyCode?: string
}

type BookingQuote = {
  currencyCode: string
  subtotalMinor: string
  addonMinor: string
  discountMinor: string
  totalMinor: string
  totalAmount: number
  addonLines?: BookingAddonLine[]
  addonAvailability?: AddonAvailabilityRow[]
  appliedOffer?: AppliedOffer | null
}

type BookingContextType = {
  state: BookingState
  slots: TimeSlot[]
  dates: DateOption[]
  durations: DurationOption[]
  courts: Court[]
  bookableEquipment: BookableEquipment[]
  addonsLoading: boolean
  addonsError: string
  maxDurationMinutes: number
  stepLoading: boolean
  stepError: string
  quote: BookingQuote | null
  selectDate: (id: string) => void
  selectTime: (id: string) => void
  selectDuration: (minutes: DurationOption['minutes']) => void
  selectCourt: (id: string) => void
  setPrivacyCurtainsRequested: (requested: boolean) => void
  toggleAddon: (id: string) => void
  updateAddonQty: (id: string, delta: 1 | -1, fulfillmentType?: 'RENT' | 'SALE') => void
  isReadyToBook: boolean
  recentBooking: any | null
  bookingHistory: any[]
  bookingError: string
  isSubmittingBooking: boolean
  confirmBooking: (options?: {
    notes?: string
    paymentMethod?: 'ONLINE' | 'CASH_ON_ARRIVAL'
    onlinePaymentProvider?: 'BENEFIT_GATEWAY' | 'BENEFIT_PAY' | 'EAZY_GATEWAY' | 'APPLE_PAY'
  }) => Promise<any>
  refreshRecentBookingAfterPayment: (bookingId: string) => Promise<void>
  markRecentBookingConfirmed: () => void
  refreshAvailability: () => Promise<void>
  resetBookingFlowAfterSuccess: () => Promise<void>
  slotIdsWithOffer: string[]
  courtIdsWithOffer: string[]
}

const BookingContext = createContext<BookingContextType | null>(null)
const DAY_FILL_WINDOW = 10

function addDaysToDateId(dateId: string, days: number) {
  const [year, month, day] = dateId.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + days))
  const nextYear = next.getUTCFullYear()
  const nextMonth = String(next.getUTCMonth() + 1).padStart(2, '0')
  const nextDay = String(next.getUTCDate()).padStart(2, '0')
  return `${nextYear}-${nextMonth}-${nextDay}`
}

function normalizeBookingRow(row: any) {
  const totalAmount = row.totalAmount ?? Number(row.totalMinor ?? 0) / 100
  const paymentStatus =
    row.paymentStatus === 'PENDING'
      ? 'Pending'
      : row.paymentStatus === 'CONFIRMED'
        ? 'Confirmed'
        : row.paymentStatus === 'FAILED'
          ? 'Failed'
          : row.paymentStatus === 'CANCELLED'
            ? 'Cancelled'
            : row.paymentStatus === 'REFUNDED'
              ? 'Refunded'
              : row.paymentStatus
  const durationMinutes =
    row.durationMinutes != null && row.durationMinutes !== ''
      ? Number(row.durationMinutes)
      : undefined
  if (row.courtName && row.slotLabel && row.dateLabel) {
    return { ...row, totalAmount, paymentStatus, durationMinutes: durationMinutes ?? row.durationMinutes }
  }
  const startIso = row.startTime
  const endIso = row.endTime
  return {
    ...row,
    courtName: row.court?.name ?? row.courtName ?? 'Court',
    slotLabel: startIso && endIso ? formatClubSlotRangeFromIso(startIso, endIso) : row.slotLabel ?? '—',
    dateLabel: startIso ? formatClubDateFromIso(startIso) : row.dateLabel ?? '—',
    totalAmount,
    paymentStatus,
    durationMinutes
  }
}

function mapWindowCourt(row: any, index: number): Court {
  const seed = COURTS.find((court) => court.name === row.name) ?? COURTS[index % COURTS.length]
  const imageIds = Array.isArray(row.imageFileIds) ? row.imageFileIds.map(String).filter(Boolean) : []
  const images = imageIds.length > 0 ? imageIds.map((fileId) => getFileContentUrl(fileId)) : [seed.image]
  return {
    id: row.id,
    name: row.name,
    image: images[0],
    images,
    tags: [row.isIndoor ? 'Indoor' : 'Outdoor'] as Court['tags'],
    surface: row.surface ?? seed.surface,
    lighting: seed.lighting,
    privacyCurtainsAvailable: Boolean(row.privacyCurtainsAvailable),
    adjustment: 0,
    recommended: seed.recommended
  }
}

function mapStartTimes(rows: any[]): TimeSlot[] {
  return rows.map((row) => ({
    id: row.localTime,
    label: row.label ?? row.localTime,
    startTimeIso: row.startTimeIso,
    state: 'available' as const
  }))
}

function mapDurations(rows: any[]): DurationOption[] {
  return rows.map((row) => ({
    minutes: row.minutes,
    courtsAvailableCount: row.courtsAvailableCount
  }))
}

function mapBookableEquipment(row: any): BookableEquipment {
  const packSize = Math.max(1, Number(row.salePackSize ?? 1) || 1)
  const rentEnabled = row.rentEnabled !== false
  const saleEnabled = Boolean(row.saleEnabled)
  const free = Math.max(0, Number(row.quantityAvailable ?? row.available ?? 0))
  return {
    id: String(row.id),
    code: typeof row.code === 'string' ? row.code : undefined,
    name: String(row.name ?? 'Add-on'),
    unitPrice: Number(row.sessionRateMinor ?? 0) / 100,
    salePackPrice: Number(row.salePackPriceMinor ?? 0) / 100,
    salePackSize: packSize,
    rentEnabled,
    saleEnabled,
    currencyCode: String(row.currencyCode ?? 'BHD'),
    maxQty: rentEnabled ? free : 0,
    maxSalePacks: saleEnabled ? Math.floor(free / packSize) : 0,
    imageUrl: row.imageFileId ? getFileContentUrl(String(row.imageFileId)) : undefined
  }
}

function quoteTotalAmount(quote: BookingQuote | null) {
  if (quote) return quote.totalAmount
  return 0
}

function buildQuoteKey(params: {
  courtId: string
  startTimeIso: string
  durationMinutes: number
  addons: Record<string, number>
}): string {
  const addonItems = addonItemsForApi(params.addons).sort((a, b) =>
    a.equipmentId.localeCompare(b.equipmentId) || a.fulfillmentType.localeCompare(b.fulfillmentType)
  )
  return JSON.stringify({
    courtId: params.courtId,
    startTime: params.startTimeIso,
    durationMinutes: params.durationMinutes,
    addonItems
  })
}

export function BookingProvider({ children }: { children: ReactNode }) {
  const { user, isLoggedIn } = useAuth() as any
  const {
    bookingHistory: rawBookingHistory,
    fetchWindowOptions,
    fetchDayFill,
    invalidateBookingHistory,
    invalidateAvailabilityCaches,
    equipmentCatalog
  } = useAppData() as any
  const bookingHistory = useMemo(
    () => (Array.isArray(rawBookingHistory) ? rawBookingHistory.map(normalizeBookingRow) : []),
    [rawBookingHistory]
  )
  const [slots, setSlots] = useState<TimeSlot[]>([])
  const [durations, setDurations] = useState<DurationOption[]>([])
  const [maxDurationMinutes, setMaxDurationMinutes] = useState(180)
  const [courts, setCourts] = useState<Court[]>([])
  const [bookableEquipment, setBookableEquipment] = useState<BookableEquipment[]>([])
  const [addonsLoading, setAddonsLoading] = useState(false)
  const [addonsError, setAddonsError] = useState('')
  const [quote, setQuote] = useState<BookingQuote | null>(null)
  const [stepLoading, setStepLoading] = useState(false)
  const [stepError, setStepError] = useState('')
  const [recentBooking, setRecentBooking] = useState<any | null>(null)
  const [bookingError, setBookingError] = useState('')
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false)
  const quoteTimerRef = useRef<number | null>(null)
  const lastQuoteKeyRef = useRef<string | null>(null)
  const quoteRequestIdRef = useRef(0)
  const quoteRef = useRef<BookingQuote | null>(null)
  const dayFillWindowRef = useRef({ from: '', toExclusive: '' })
  const [dateFillById, setDateFillById] = useState<Record<string, number>>({})
  const [slotIdsWithOffer, setSlotIdsWithOffer] = useState<string[]>([])
  const [courtIdsWithOffer, setCourtIdsWithOffer] = useState<string[]>([])
  const [state, setState] = useState<BookingState>({
    date: null,
    time: null,
    duration: null,
    court: null,
    addons: {},
    privacyCurtainsRequested: false,
    totalPrice: 0
  })
  const persistReadyRef = useRef(false)
  const hydrateRanRef = useRef(false)

  useEffect(() => {
    quoteRef.current = quote
  }, [quote])

  useEffect(() => {
    setState((prev) => ({ ...prev, totalPrice: quoteTotalAmount(quote) }))
  }, [quote])

  const invalidateQuote = useCallback(() => {
    quoteRequestIdRef.current += 1
    if (quoteTimerRef.current != null) {
      window.clearTimeout(quoteTimerRef.current)
      quoteTimerRef.current = null
    }
    lastQuoteKeyRef.current = null
    setQuote(null)
  }, [])

  const loadDayFill = async (fromDateId: string) => {
    try {
      const payload = await fetchDayFill(fromDateId, DAY_FILL_WINDOW)
      const metrics = Array.isArray(payload.metrics) ? payload.metrics : []
      setDateFillById((prev) => {
        const next = { ...prev }
        for (const row of metrics) {
          next[row.date] = row.fillPercent / 100
        }
        return next
      })
      const from = payload.from ?? fromDateId
      dayFillWindowRef.current = {
        from,
        toExclusive: addDaysToDateId(from, payload.days ?? DAY_FILL_WINDOW)
      }
    } catch {
      /* Keep existing fill values when the metrics request fails. */
    }
  }

  const ensureDayFillForDate = (dateId: string) => {
    const { from, toExclusive } = dayFillWindowRef.current
    if (!from || dateId < from || dateId >= toExclusive) {
      void loadDayFill(dateId)
    }
  }

  const loadStartTimes = async (dateId: string): Promise<TimeSlot[]> => {
    setStepLoading(true)
    setStepError('')
    setSlotIdsWithOffer([])
    try {
      const payload = await fetchWindowOptions({ date: dateId })
      const mapped = mapStartTimes(payload.startTimes ?? [])
      setSlots(mapped)
      setSlotIdsWithOffer(payload.slotsWithOffers ?? [])
      return mapped
    } catch (error: any) {
      setSlots([])
      setSlotIdsWithOffer([])
      setStepError(formatApiError(error))
      return []
    } finally {
      setStepLoading(false)
    }
  }

  const loadDurations = async (dateId: string, startTime: string): Promise<DurationOption[]> => {
    setStepLoading(true)
    setStepError('')
    try {
      const payload = await fetchWindowOptions({ date: dateId, startTime })
      const mapped = mapDurations(payload.durations ?? [])
      setDurations(mapped)
      setMaxDurationMinutes(payload.maxDurationMinutes ?? 180)
      return mapped
    } catch (error: any) {
      setDurations([])
      setMaxDurationMinutes(0)
      setStepError(formatApiError(error))
      return []
    } finally {
      setStepLoading(false)
    }
  }

  const loadCourts = async (
    dateId: string,
    startTime: string,
    durationMinutes: number
  ): Promise<Court[]> => {
    setStepLoading(true)
    setStepError('')
    setCourtIdsWithOffer([])
    try {
      const payload = await fetchWindowOptions({ date: dateId, startTime, durationMinutes })
      const mapped = (payload.courts ?? []).map(mapWindowCourt)
      setCourts(mapped)
      setCourtIdsWithOffer(payload.courtsWithOffers ?? [])
      return mapped
    } catch (error: any) {
      setCourts([])
      setCourtIdsWithOffer([])
      setStepError(formatApiError(error))
      return []
    } finally {
      setStepLoading(false)
    }
  }

  const persistDraftFromState = useCallback((next: BookingState) => {
    if (!next.date?.id) {
      clearBookingDraft()
      return
    }
    writeBookingDraft({
      dateId: next.date.id,
      timeId: next.time?.id ?? null,
      startTimeIso: next.time?.startTimeIso ?? null,
      durationMinutes: next.duration?.minutes ?? null,
      courtId: next.court?.id ?? null,
      addons: next.addons ?? {},
      privacyCurtainsRequested: Boolean(next.privacyCurtainsRequested),
    })
  }, [])

  useEffect(() => {
    if (hydrateRanRef.current) return
    hydrateRanRef.current = true

    const draft = readBookingDraft()
    const run = async () => {
      if (draft?.dateId) {
        const selectedDate = DATE_OPTIONS.find((item) => item.id === draft.dateId) ?? null
        if (!selectedDate) {
          clearBookingDraft()
          if (DATE_OPTIONS[0]) void loadDayFill(DATE_OPTIONS[0].id)
          persistReadyRef.current = true
          return
        }

        void loadDayFill(selectedDate.id)
        const availableSlots = await loadStartTimes(selectedDate.id)
        let selectedTime: TimeSlot | null = null
        if (draft.timeId || draft.startTimeIso) {
          selectedTime =
            availableSlots.find(
              (slot) =>
                slot.state !== 'unavailable' &&
                ((draft.timeId && slot.id === draft.timeId) ||
                  (draft.startTimeIso && slot.startTimeIso === draft.startTimeIso))
            ) ?? null
        }

        if (!selectedTime) {
          setState({
            date: selectedDate,
            time: null,
            duration: null,
            court: null,
            addons: {},
            privacyCurtainsRequested: false,
            totalPrice: 0,
          })
          writeBookingDraft({
            dateId: selectedDate.id,
            timeId: null,
            startTimeIso: null,
            durationMinutes: null,
            courtId: null,
            addons: {},
            privacyCurtainsRequested: false,
          })
          persistReadyRef.current = true
          return
        }

        const availableDurations = await loadDurations(selectedDate.id, selectedTime.id)
        let selectedDuration: DurationOption | null = null
        if (draft.durationMinutes != null) {
          selectedDuration =
            availableDurations.find((d) => d.minutes === draft.durationMinutes) ?? null
        }

        if (!selectedDuration) {
          setState({
            date: selectedDate,
            time: selectedTime,
            duration: null,
            court: null,
            addons: {},
            privacyCurtainsRequested: false,
            totalPrice: 0,
          })
          writeBookingDraft({
            dateId: selectedDate.id,
            timeId: selectedTime.id,
            startTimeIso: selectedTime.startTimeIso ?? null,
            durationMinutes: null,
            courtId: null,
            addons: {},
            privacyCurtainsRequested: false,
          })
          persistReadyRef.current = true
          return
        }

        const availableCourts = await loadCourts(
          selectedDate.id,
          selectedTime.id,
          selectedDuration.minutes
        )
        const selectedCourt = draft.courtId
          ? availableCourts.find((court) => court.id === draft.courtId) ?? null
          : null
        const privacyCurtainsRequested = Boolean(
          selectedCourt?.privacyCurtainsAvailable && draft.privacyCurtainsRequested
        )

        setState({
          date: selectedDate,
          time: selectedTime,
          duration: selectedDuration,
          court: selectedCourt,
          addons: selectedCourt ? draft.addons ?? {} : {},
          privacyCurtainsRequested,
          totalPrice: 0,
        })
        writeBookingDraft({
          dateId: selectedDate.id,
          timeId: selectedTime.id,
          startTimeIso: selectedTime.startTimeIso ?? null,
          durationMinutes: selectedDuration.minutes,
          courtId: selectedCourt?.id ?? null,
          addons: selectedCourt ? draft.addons ?? {} : {},
          privacyCurtainsRequested,
        })
        persistReadyRef.current = true
        return
      }

      if (!DATE_OPTIONS[0]) {
        persistReadyRef.current = true
        return
      }
      void loadDayFill(DATE_OPTIONS[0].id)
      if (isMockMode) {
        const initialDate = DATE_OPTIONS[0]
        setState((prev) => ({
          ...prev,
          date: initialDate,
          time: null,
          duration: null,
          court: null,
          totalPrice: 0,
        }))
        void loadStartTimes(initialDate.id)
      }
      persistReadyRef.current = true
    }

    void run()
  }, [])

  useEffect(() => {
    if (!persistReadyRef.current) return
    if (recentBooking) {
      clearBookingDraft()
      return
    }
    persistDraftFromState(state)
  }, [
    state.date?.id,
    state.time?.id,
    state.time?.startTimeIso,
    state.duration?.minutes,
    state.court?.id,
    state.addons,
    state.privacyCurtainsRequested,
    recentBooking,
    persistDraftFromState,
  ])

  const reloadAvailabilityForDate = async (dateId: string) => {
    await invalidateAvailabilityCaches()
    await Promise.all([loadStartTimes(dateId), loadDayFill(dateId)])
  }

  const refreshAvailability = async () => {
    const dateId = state.date?.id ?? DATE_OPTIONS[0]?.id
    if (!dateId) return
    await reloadAvailabilityForDate(dateId)
  }

  const resetBookingFlowAfterSuccess = async () => {
    const bookedDateId = state.date?.id ?? DATE_OPTIONS[0]?.id
    const bookedDate =
      DATE_OPTIONS.find((item) => item.id === bookedDateId) ?? DATE_OPTIONS[0] ?? null

    clearBookingDraft()
    invalidateQuote()
    setSlots([])
    setDurations([])
    setCourts([])
    setSlotIdsWithOffer([])
    setCourtIdsWithOffer([])
    setBookableEquipment([])
    setAddonsError('')
    setStepError('')
    setBookingError('')

    setState({
      date: bookedDate,
      time: null,
      duration: null,
      court: null,
      addons: {},
      privacyCurtainsRequested: false,
      totalPrice: 0
    })

    if (bookedDate) {
      await reloadAvailabilityForDate(bookedDate.id)
    } else if (DATE_OPTIONS[0]) {
      await invalidateAvailabilityCaches()
      await loadDayFill(DATE_OPTIONS[0].id)
    }

    if (isLoggedIn) {
      await invalidateBookingHistory()
    }
  }

  const loadBookableEquipment = async () => {
    setAddonsLoading(true)
    setAddonsError('')
    try {
      const rows = equipmentCatalog?.length
        ? equipmentCatalog
        : await bookingApi.getBookableEquipment()
      const mapped = Array.isArray(rows) ? rows.map(mapBookableEquipment) : []
      setBookableEquipment(mapped)
      setState((prev) => {
        const addons: Record<string, number> = {}
        for (const item of mapped) {
          const rentKey = addonQtyKey(item.id, 'RENT')
          const saleKey = addonQtyKey(item.id, 'SALE')
          const legacyQty = prev.addons[item.id] ?? 0
          addons[rentKey] = Math.min(prev.addons[rentKey] ?? legacyQty, item.maxQty)
          addons[saleKey] = Math.min(prev.addons[saleKey] ?? 0, item.maxSalePacks)
        }
        return { ...prev, addons }
      })
    } catch (error: any) {
      setBookableEquipment([])
      setAddonsError(formatApiError(error))
    } finally {
      setAddonsLoading(false)
    }
  }

  const fetchQuoteIfNeeded = useCallback((
    court: Court,
    time: TimeSlot,
    duration: DurationOption,
    addons: Record<string, number>
  ) => {
    if (quoteTimerRef.current != null) {
      window.clearTimeout(quoteTimerRef.current)
      quoteTimerRef.current = null
    }
    if (!court?.id || !time?.startTimeIso || !duration) {
      invalidateQuote()
      return
    }
    const key = buildQuoteKey({
      courtId: court.id,
      startTimeIso: time.startTimeIso,
      durationMinutes: duration.minutes,
      addons
    })
    if (key === lastQuoteKeyRef.current && quoteRef.current) {
      return
    }
    const requestId = ++quoteRequestIdRef.current
    quoteTimerRef.current = window.setTimeout(async () => {
      try {
        const addonItems = addonItemsForApi(addons)
        const nextQuote = await bookingApi.quoteBooking({
          courtId: court.id,
          startTime: time.startTimeIso,
          durationMinutes: duration.minutes,
          ...(addonItems.length ? { addonItems } : {})
        })
        if (requestId !== quoteRequestIdRef.current) return
        lastQuoteKeyRef.current = key
        setQuote(nextQuote)
        setBookingError('')
      } catch (error: any) {
        if (requestId !== quoteRequestIdRef.current) return
        lastQuoteKeyRef.current = null
        setQuote(null)
        if (!isMockMode) setBookingError(formatApiError(error))
      }
    }, 250)
  }, [invalidateQuote])

  const selectDate = (id: string) => {
    const selectedDate = DATE_OPTIONS.find((item) => item.id === id) ?? null
    setState((prev) => ({
      ...prev,
      date: selectedDate,
      time: null,
      duration: null,
      court: null,
      privacyCurtainsRequested: false,
      totalPrice: 0
    }))
    setDurations([])
    setCourts([])
    setSlotIdsWithOffer([])
    setCourtIdsWithOffer([])
    setBookableEquipment([])
    invalidateQuote()
    if (!selectedDate) {
      setSlots([])
      return
    }
    ensureDayFillForDate(selectedDate.id)
    void loadStartTimes(selectedDate.id)
  }

  const selectTime = (id: string) => {
    const selectedTime = slots.find((slot) => slot.id === id && slot.state !== 'unavailable') ?? null
    if (!selectedTime || !state.date) return
    setState((prev) => ({
      ...prev,
      time: selectedTime,
      duration: null,
      court: null,
      privacyCurtainsRequested: false,
      totalPrice: 0
    }))
    setCourts([])
    setCourtIdsWithOffer([])
    setBookableEquipment([])
    invalidateQuote()
    void loadDurations(state.date.id, selectedTime.id)
  }

  const selectDuration = (minutes: DurationOption['minutes']) => {
    const selectedDuration = durations.find((duration) => duration.minutes === minutes)
    if (!selectedDuration || !state.date || !state.time) return
    setState((prev) => ({
      ...prev,
      duration: selectedDuration,
      court: null,
      privacyCurtainsRequested: false,
      totalPrice: 0
    }))
    setBookableEquipment([])
    invalidateQuote()
    void loadCourts(state.date.id, state.time.id, selectedDuration.minutes)
  }

  const selectCourt = (id: string) => {
    const selectedCourt = courts.find((court) => court.id === id) ?? null
    setState((prev) => ({
      ...prev,
      court: selectedCourt,
      privacyCurtainsRequested:
        selectedCourt?.privacyCurtainsAvailable && prev.privacyCurtainsRequested
          ? true
          : false,
    }))
  }

  const setPrivacyCurtainsRequested = (requested: boolean) => {
    setState((prev) => {
      if (!prev.court?.privacyCurtainsAvailable) {
        return { ...prev, privacyCurtainsRequested: false }
      }
      return { ...prev, privacyCurtainsRequested: Boolean(requested) }
    })
  }

  useEffect(() => {
    if (!state.court?.id) {
      setBookableEquipment([])
      setAddonsError('')
      setAddonsLoading(false)
      return
    }
    void loadBookableEquipment()
  }, [state.court?.id])

  useEffect(() => {
    const rows = quote?.addonAvailability
    if (!rows?.length) return
    setBookableEquipment((prev) =>
      prev.map((item) => {
        const row = rows.find((r) => r.equipmentId === item.id)
        if (!row) return item
        return {
          ...item,
          rentEnabled: row.rentEnabled ?? item.rentEnabled,
          saleEnabled: row.saleEnabled ?? item.saleEnabled,
          salePackSize: row.salePackSize ?? item.salePackSize,
          maxQty: Math.max(0, Number(row.availableRentQuantity ?? row.availableQuantity ?? 0)),
          maxSalePacks: Math.max(0, Number(row.availableSalePacks ?? 0))
        }
      })
    )
    setState((prev) => {
      const addons = { ...prev.addons }
      let changed = false
      for (const row of rows) {
        const rentMax = Math.max(0, Number(row.availableRentQuantity ?? row.availableQuantity ?? 0))
        const saleMax = Math.max(0, Number(row.availableSalePacks ?? 0))
        const rentKey = addonQtyKey(row.equipmentId, 'RENT')
        const saleKey = addonQtyKey(row.equipmentId, 'SALE')
        const legacyKey = row.equipmentId
        if (addons[legacyKey] != null && addons[rentKey] == null) {
          addons[rentKey] = addons[legacyKey]
          delete addons[legacyKey]
          changed = true
        }
        if (addons[rentKey] != null) {
          const clamped = Math.min(addons[rentKey] ?? 0, rentMax)
          if (clamped !== addons[rentKey]) {
            addons[rentKey] = clamped
            changed = true
          }
        }
        if (addons[saleKey] != null) {
          const clamped = Math.min(addons[saleKey] ?? 0, saleMax)
          if (clamped !== addons[saleKey]) {
            addons[saleKey] = clamped
            changed = true
          }
        }
      }
      if (!changed) return prev
      return { ...prev, addons }
    })
  }, [quote?.addonAvailability])

  const toggleAddon = (id: string) => {
    const key = addonQtyKey(id, 'RENT')
    setState((prev) => ({
      ...prev,
      addons: { ...prev.addons, [key]: (prev.addons[key] ?? prev.addons[id] ?? 0) > 0 ? 0 : 1 }
    }))
  }

  const updateAddonQty = (id: string, delta: 1 | -1, fulfillmentType: 'RENT' | 'SALE' = 'RENT') => {
    const item = bookableEquipment.find((row) => row.id === id)
    const maxQty = fulfillmentType === 'SALE' ? (item?.maxSalePacks ?? 0) : (item?.maxQty ?? 0)
    const key = addonQtyKey(id, fulfillmentType)
    setState((prev) => {
      const current = prev.addons[key] ?? (fulfillmentType === 'RENT' ? prev.addons[id] ?? 0 : 0)
      const next = Math.max(0, Math.min(maxQty, current + delta))
      return {
        ...prev,
        addons: { ...prev.addons, [key]: next }
      }
    })
  }

  const quoteInputsKey = useMemo(() => {
    if (!state.court?.id || !state.time?.startTimeIso || !state.duration) return ''
    return buildQuoteKey({
      courtId: state.court.id,
      startTimeIso: state.time.startTimeIso,
      durationMinutes: state.duration.minutes,
      addons: state.addons
    })
  }, [state.court?.id, state.time?.startTimeIso, state.duration?.minutes, state.addons])

  useEffect(() => {
    if (!state.court || !state.time?.startTimeIso || !state.duration || addonsLoading) return
    fetchQuoteIfNeeded(state.court, state.time, state.duration, state.addons)
  }, [quoteInputsKey, addonsLoading, state.court, state.time, state.duration, state.addons, fetchQuoteIfNeeded])

  const confirmBooking = async (options?: {
    notes?: string
    paymentMethod?: 'ONLINE' | 'CASH_ON_ARRIVAL'
    onlinePaymentProvider?: 'BENEFIT_GATEWAY' | 'BENEFIT_PAY' | 'EAZY_GATEWAY' | 'APPLE_PAY'
  }) => {
    if (!state.date || !state.time || !state.duration || !state.court) {
      throw new Error('Complete date, slot, duration, and court before payment.')
    }
    setBookingError('')
    setIsSubmittingBooking(true)
    try {
      const addonItems = addonItemsForApi(state.addons)
      const notesTrimmed = options?.notes?.trim()
      const startTime = state.time.startTimeIso ?? `${state.date.id}T${state.time.id}:00.000Z`
      const durationMinutes = state.duration.minutes

      let playerName = ''
      let playerEmail = ''
      let memberId: string | null = null
      let guestVerified = true

      if (!isMockMode) {
        if (!user) {
          throw new Error('Please log in to complete your booking.')
        }
        playerName = String(user.fullName ?? '').trim()
        playerEmail = String(user.email ?? '').trim()
        if (!playerName || !playerEmail) {
          throw new Error('Your account name and email are required to complete booking.')
        }
        memberId = user.role === 'MEMBER' ? user.id ?? null : null
        guestVerified = user.role !== 'MEMBER'
      }

      const payload = isMockMode
        ? {
            courtId: state.court.id,
            courtName: state.court.name,
            slotId: state.time.id,
            slotLabel: state.time.label,
            dateId: state.date.id,
            dateLabel: state.date.dateLabel,
            durationMinutes,
            totalAmount: state.totalPrice
          }
        : {
            courtId: state.court.id,
            startTime,
            durationMinutes,
            playerName,
            playerEmail,
            memberId,
            guestVerified,
            ...(addonItems.length ? { addonItems } : {}),
            ...(state.privacyCurtainsRequested ? { privacyCurtainsRequested: true } : {}),
            ...(quote?.appliedOffer?.id ? { offerId: quote.appliedOffer.id } : {}),
            ...(notesTrimmed ? { notes: notesTrimmed } : {}),
            paymentMethod: options?.paymentMethod ?? 'ONLINE',
            ...(options?.onlinePaymentProvider ? { onlinePaymentProvider: options.onlinePaymentProvider } : {}),
          }

      const created = await bookingApi.createBooking(payload, {
        'x-idempotency-key': createIdempotencyKey()
      })
      const requiresPaymentCheckout = Boolean(
        created.requiresPaymentCheckout ?? created.requiresPaymentRedirect
      )
      const baseRow = requiresPaymentCheckout
        ? normalizeBookingRow(buildRecentBookingFromCheckoutResponse(created, state, quote))
        : normalizeBookingRow(created)
      const normalized = {
        ...baseRow,
        requiresPaymentRedirect: Boolean(created.requiresPaymentRedirect),
        requiresPaymentCheckout,
        paymentProvider: created.paymentProvider ?? created.payment?.provider ?? null,
        benefitEnabled: Boolean(created.paymentProvider && created.paymentProvider !== 'MOCK'),
        paymentMeta: created.payment ?? null,
        paymentId: created.paymentId ?? created.payment?.id ?? null,
        bookingId: created.id ?? created.bookingId ?? null,
        checkoutDraft: created.checkoutDraft ?? null
      }
      setRecentBooking(normalized)
      clearBookingDraft()
      if (!normalized.requiresPaymentCheckout && !created.requiresPaymentRedirect) {
        await resetBookingFlowAfterSuccess()
      }
      return normalized
    } catch (error: any) {
      const message = formatApiError(error)
      setBookingError(message)
      throw error
    } finally {
      setIsSubmittingBooking(false)
    }
  }

  const refreshRecentBookingAfterPayment = useCallback(async (bookingId: string) => {
    const row = await bookingApi.getBooking(bookingId)
    setRecentBooking(normalizeBookingRow({ ...row, paymentStatus: 'CONFIRMED' }))
    if (isLoggedIn) {
      await invalidateBookingHistory()
    }
  }, [isLoggedIn, invalidateBookingHistory])

  const markRecentBookingConfirmed = useCallback(() => {
    setRecentBooking((prev) =>
      prev ? { ...prev, paymentStatus: 'Confirmed' } : prev
    )
  }, [])

  const dates = useMemo(
    () => DATE_OPTIONS.map((date) => ({
      ...date,
      capacity: dateFillById[date.id] ?? date.capacity
    })),
    [dateFillById]
  )

  const value = useMemo(
    () => ({
      state,
      slots,
      dates,
      durations,
      courts,
      bookableEquipment,
      addonsLoading,
      addonsError,
      maxDurationMinutes,
      stepLoading,
      stepError,
      quote,
      selectDate,
      selectTime,
      selectDuration,
      selectCourt,
      setPrivacyCurtainsRequested,
      toggleAddon,
      updateAddonQty,
      isReadyToBook: Boolean(state.date && state.time && state.duration && state.court),
      recentBooking,
      bookingHistory,
      bookingError,
      isSubmittingBooking,
      confirmBooking,
      refreshRecentBookingAfterPayment,
      markRecentBookingConfirmed,
      refreshAvailability,
      resetBookingFlowAfterSuccess,
      slotIdsWithOffer,
      courtIdsWithOffer
    }),
    [state, slots, dates, durations, courts, bookableEquipment, addonsLoading, addonsError, maxDurationMinutes, stepLoading, stepError, quote, recentBooking, bookingHistory, bookingError, isSubmittingBooking, slotIdsWithOffer, courtIdsWithOffer, selectDate, selectTime, selectDuration, selectCourt, setPrivacyCurtainsRequested, toggleAddon, updateAddonQty, confirmBooking, refreshRecentBookingAfterPayment, markRecentBookingConfirmed, refreshAvailability, resetBookingFlowAfterSuccess]
  )

  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>
}

export function useBooking() {
  const context = useContext(BookingContext)
  if (!context) throw new Error('useBooking must be used inside BookingProvider')
  return context
}
