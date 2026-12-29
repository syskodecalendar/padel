import { formatClubDateFromIso, formatClubSlotRangeFromIso } from '../utils/time'
import type { BookingState } from './types'

type CheckoutQuote = {
  totalAmount?: number
  addonLines?: Array<{
    equipmentId: string
    name: string
    quantity: number
    lineTotalMinor: string
  }>
} | null

export function buildRecentBookingFromCheckoutResponse(
  created: any,
  state: BookingState,
  quote: CheckoutQuote
) {
  const draft = created.checkoutDraft ?? {}
  const startIso = draft.startTime ?? state.time?.startTimeIso ?? null
  const durationMinutes = Number(draft.durationMinutes ?? state.duration?.minutes ?? 0)
  const endIso = startIso
    ? new Date(new Date(startIso).getTime() + durationMinutes * 60000).toISOString()
    : undefined
  const addonItems = (quote?.addonLines ?? [])
    .filter((line) => line.quantity > 0)
    .map((line) => ({
      equipmentId: line.equipmentId,
      name: line.name,
      quantity: line.quantity,
      fulfillmentType: line.fulfillmentType,
      totalMinor: line.lineTotalMinor
    }))
  const totalAmount = draft.totalAmount ?? quote?.totalAmount ?? state.totalPrice
  const courtName = state.court?.name ?? 'Court'
  const dateLabel = state.date?.dateLabel ?? (startIso ? formatClubDateFromIso(startIso) : '—')
  const slotLabel =
    startIso && endIso
      ? formatClubSlotRangeFromIso(startIso, endIso)
      : state.time?.label ?? '—'

  return {
    ...created,
    id: created.id ?? created.bookingId ?? null,
    startTime: startIso,
    endTime: endIso,
    durationMinutes,
    totalAmount,
    paymentStatus: 'Pending',
    courtName,
    dateLabel,
    slotLabel,
    addonItems
  }
}
