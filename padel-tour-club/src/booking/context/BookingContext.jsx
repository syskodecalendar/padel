/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { ADDONS, COURTS, DURATION_OPTIONS } from '../data'

const BookingContext = createContext(null)
const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api'
const initialDuration = DURATION_OPTIONS[0]

function buildDateOptions() {
  return Array.from({ length: 5 }).map((_, index) => {
    const date = new Date()
    date.setDate(date.getDate() + index)
    return {
      id: date.toISOString().slice(0, 10),
      label: index === 0 ? 'Today' : date.toLocaleDateString('en-US', { weekday: 'short' }),
      dayName: date.toLocaleDateString('en-US', { weekday: 'short' }),
      dateLabel: date.toLocaleDateString('en-US', { day: '2-digit', month: 'short' }),
      capacity: 0.55,
    }
  })
}

function computeTotal(time, duration, court, addons) {
  const base = time ? time.price * duration.multiplier : 0
  const courtAdjustment = court?.adjustment ?? 0
  const addonsTotal = ADDONS.reduce((sum, addon) => sum + addon.price * addons[addon.id], 0)
  return Math.round((base + courtAdjustment + addonsTotal) * 100) / 100
}

export function BookingProvider({ children }) {
  const [dates] = useState(buildDateOptions)
  const [slots, setSlots] = useState([])
  const [courts, setCourts] = useState(COURTS)
  const [bookingStatus, setBookingStatus] = useState({ loading: false, success: false, error: null })
  const [state, setState] = useState({
    date: null,
    time: null,
    duration: initialDuration,
    court: null,
    addons: { racket: 0 },
    totalPrice: computeTotal(null, initialDuration, null, { racket: 0 }),
  })

  useEffect(() => {
    fetch(`${API_BASE}/courts`)
      .then((response) => response.json())
      .then((items) => {
        if (!Array.isArray(items) || items.length === 0) return
        setCourts(
          items.map((court, index) => ({
            ...court,
            image: COURTS[index % COURTS.length]?.image ?? COURTS[0].image,
            tags: [court.isIndoor ? 'Indoor' : 'Outdoor'],
            lighting: 'Standard LED',
            adjustment: 0,
          })),
        )
      })
      .catch(() => null)
  }, [])

  useEffect(() => {
    if (!state.date?.id) return
    fetch(`${API_BASE}/courts/availability?date=${state.date.id}`)
      .then((response) => response.json())
      .then((items) => {
        if (!Array.isArray(items)) return
        setSlots(
          items.map((slot) => ({
            id: slot.id,
            label: slot.startTime,
            price: Number((slot.court?.basePrice ?? 30).toFixed(2)),
            state: slot.isPeak ? 'peak' : 'available',
            courtId: slot.courtId,
          })),
        )
      })
      .catch(() => setSlots([]))
  }, [state.date?.id])

  const withTotal = (nextState) => ({
    ...nextState,
    totalPrice: computeTotal(nextState.time, nextState.duration, nextState.court, nextState.addons),
  })

  const selectDate = (id) => {
    const selectedDate = dates.find((item) => item.id === id) ?? null
    setState((prev) => withTotal({ ...prev, date: selectedDate, time: null, court: null }))
  }

  const selectTime = (id) => {
    const selectedTime = slots.find((slot) => slot.id === id && slot.state !== 'unavailable') ?? null
    if (!selectedTime) return
    const linkedCourt = courts.find((court) => court.id === selectedTime.courtId) ?? state.court
    setState((prev) => withTotal({ ...prev, time: selectedTime, court: linkedCourt ?? null }))
  }

  const selectDuration = (minutes) => {
    const selectedDuration = DURATION_OPTIONS.find((duration) => duration.minutes === minutes)
    if (!selectedDuration) return
    setState((prev) => withTotal({ ...prev, duration: selectedDuration }))
  }

  const selectCourt = (id) => {
    const selectedCourt = courts.find((court) => court.id === id) ?? null
    setState((prev) => withTotal({ ...prev, court: selectedCourt }))
  }

  const toggleAddon = (id) => {
    setState((prev) =>
      withTotal({
        ...prev,
        addons: { ...prev.addons, [id]: prev.addons[id] > 0 ? 0 : 1 },
      }),
    )
  }

  const updateAddonQty = (id, delta) => {
    setState((prev) =>
      withTotal({
        ...prev,
        addons: { ...prev.addons, [id]: Math.max(0, prev.addons[id] + delta) },
      }),
    )
  }

  const confirmBooking = async () => {
    if (!state.date || !state.time || !state.court) return false
    setBookingStatus({ loading: true, success: false, error: null })
    try {
      const startTime = new Date(`${state.date.id}T${state.time.label}:00.000Z`)
      const response = await fetch(`${API_BASE}/bookings`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          courtId: state.court.id,
          startTime: startTime.toISOString(),
          durationMinutes: state.duration.minutes,
          playerName: 'Guest Player',
          playerEmail: 'guest@example.com',
          guestVerified: true,
        }),
      })
      if (!response.ok) throw new Error('Unable to complete booking')
      setBookingStatus({ loading: false, success: true, error: null })
      return true
    } catch (error) {
      setBookingStatus({ loading: false, success: false, error: error.message })
      return false
    }
  }

  const value = {
    state,
    slots,
    dates,
    durations: DURATION_OPTIONS,
    courts,
    selectDate,
    selectTime,
    selectDuration,
    selectCourt,
    toggleAddon,
    updateAddonQty,
    isReadyToBook: useMemo(() => Boolean(state.date && state.time && state.court), [state]),
    confirmBooking,
    bookingStatus,
  }

  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>
}

export function useBooking() {
  const context = useContext(BookingContext)
  if (!context) throw new Error('useBooking must be used inside BookingProvider')
  return context
}
