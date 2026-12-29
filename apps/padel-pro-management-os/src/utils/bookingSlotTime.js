/** Club operates in Bahrain; member booking uses this for "today" and slot cutoffs. */
export const CLUB_TIMEZONE = 'Asia/Bahrain'

export function todayDateKey(timeZone = CLUB_TIMEZONE) {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone })
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

export function addDaysToDateKey(dateKey, days, timeZone = CLUB_TIMEZONE) {
  const [year, month, day] = dateKey.split('-').map(Number)
  const anchor = new Date(Date.UTC(year, month - 1, day))
  anchor.setUTCDate(anchor.getUTCDate() + days)
  try {
    return anchor.toLocaleDateString('en-CA', { timeZone })
  } catch {
    return `${anchor.getUTCFullYear()}-${String(anchor.getUTCMonth() + 1).padStart(2, '0')}-${String(anchor.getUTCDate()).padStart(2, '0')}`
  }
}
