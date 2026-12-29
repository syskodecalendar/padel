import { CLUB_TIMEZONE } from './bookingSlotTime'
import { intlLocale } from '../i18n/constants.js'

function parseIsoDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Encode club wall clock as UTC ms (matches API buildStartTimeIso / display helpers). */
export function clubWallClockToUtcMs(date = new Date(), timeZone = CLUB_TIMEZONE) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date)
    const pick = (type) => Number(parts.find((p) => p.type === type)?.value ?? 0)
    return Date.UTC(pick('year'), pick('month') - 1, pick('day'), pick('hour'), pick('minute'), pick('second'))
  } catch {
    return date.getTime()
  }
}

/** True when club-local slot end (stored as UTC components) has passed. */
export function hasClubSlotEnded(endIso, at = new Date(), timeZone = CLUB_TIMEZONE) {
  const end = parseIsoDate(endIso)
  if (!end) return false
  return clubWallClockToUtcMs(at, timeZone) >= end.getTime()
}

export function formatClubClockFromIso(value) {
  const date = parseIsoDate(value)
  if (!date) return '—'

  const hours24 = date.getUTCHours()
  const minutes = String(date.getUTCMinutes()).padStart(2, '0')
  const meridiem = hours24 >= 12 ? 'PM' : 'AM'
  let hour12 = hours24 % 12
  if (hour12 === 0) hour12 = 12

  return `${hour12}:${minutes} ${meridiem}`
}

export function formatClubSlotRangeFromIso(startIso, endIso) {
  return `${formatClubClockFromIso(startIso)} – ${formatClubClockFromIso(endIso)}`
}

export function formatClubDateFromIso(value, locale) {
  const date = parseIsoDate(value)
  if (!date) return '—'

  const tag = intlLocale(locale)
  try {
    return new Intl.DateTimeFormat(tag, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date)
  } catch {
    const day = String(date.getUTCDate()).padStart(2, '0')
    const month = date.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })
    const year = date.getUTCFullYear()
    return `${day} ${month} ${year}`
  }
}
