const STORAGE_KEY = 'padel-pro-booking-draft'
/** Draft TTL from last write (30 minutes). */
export const BOOKING_DRAFT_TTL_MS = 30 * 60 * 1000

export type BookingDraft = {
  dateId: string
  timeId: string | null
  startTimeIso: string | null
  durationMinutes: number | null
  courtId: string | null
  addons: Record<string, number>
  privacyCurtainsRequested?: boolean
  savedAt: number
  expiresAt: number
}

function isPlainAddons(value: unknown): value is Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.values(value).every((qty) => typeof qty === 'number' && Number.isFinite(qty))
}

function parseDraft(raw: string | null): BookingDraft | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<BookingDraft>
    if (typeof parsed.dateId !== 'string' || !parsed.dateId) return null
    if (typeof parsed.savedAt !== 'number' || typeof parsed.expiresAt !== 'number') return null
    if (!isPlainAddons(parsed.addons ?? {})) return null
    return {
      dateId: parsed.dateId,
      timeId: typeof parsed.timeId === 'string' ? parsed.timeId : null,
      startTimeIso: typeof parsed.startTimeIso === 'string' ? parsed.startTimeIso : null,
      durationMinutes:
        typeof parsed.durationMinutes === 'number' && Number.isFinite(parsed.durationMinutes)
          ? parsed.durationMinutes
          : null,
      courtId: typeof parsed.courtId === 'string' ? parsed.courtId : null,
      addons: (parsed.addons ?? {}) as Record<string, number>,
      privacyCurtainsRequested: Boolean(parsed.privacyCurtainsRequested),
      savedAt: parsed.savedAt,
      expiresAt: parsed.expiresAt,
    }
  } catch {
    return null
  }
}

export function readBookingDraft(now = Date.now()): BookingDraft | null {
  try {
    const draft = parseDraft(sessionStorage.getItem(STORAGE_KEY))
    if (!draft) return null
    if (draft.expiresAt <= now) {
      clearBookingDraft()
      return null
    }
    return draft
  } catch {
    return null
  }
}

export function writeBookingDraft(
  input: Omit<BookingDraft, 'savedAt' | 'expiresAt'>,
  now = Date.now()
): void {
  if (!input.dateId) {
    clearBookingDraft()
    return
  }
  const draft: BookingDraft = {
    dateId: input.dateId,
    timeId: input.timeId ?? null,
    startTimeIso: input.startTimeIso ?? null,
    durationMinutes: input.durationMinutes ?? null,
    courtId: input.courtId ?? null,
    addons: input.addons ?? {},
    privacyCurtainsRequested: Boolean(input.privacyCurtainsRequested),
    savedAt: now,
    expiresAt: now + BOOKING_DRAFT_TTL_MS,
  }
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearBookingDraft(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}
