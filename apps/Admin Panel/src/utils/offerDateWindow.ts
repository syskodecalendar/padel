import type { WeekdayKey } from '../types';

const DEFAULT_TIMEZONE = 'Asia/Bahrain';

/** Matches API DAY_KEYS order (Date#getUTCDay). */
export const WEEKDAY_ORDER: WeekdayKey[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function todayDateKey(timeZone = DEFAULT_TIMEZONE): string {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function weekdayFromDateKey(dateKey: string): WeekdayKey {
  const [year, month, day] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return WEEKDAY_ORDER[utc.getUTCDay()];
}

/** Calendar days from `from` through `to` inclusive (UTC date walk, aligned with API). */
export function weekdaysInDateRange(from: string, to: string): Set<WeekdayKey> {
  const result = new Set<WeekdayKey>();
  if (!from || !to || from > to) return result;

  const [y0, m0, d0] = from.split('-').map(Number);
  const [y1, m1, d1] = to.split('-').map(Number);
  let cursor = Date.UTC(y0, m0 - 1, d0);
  const end = Date.UTC(y1, m1 - 1, d1);

  while (cursor <= end) {
    result.add(WEEKDAY_ORDER[new Date(cursor).getUTCDay()]);
    cursor += 86_400_000;
  }
  return result;
}

export function clampToDateRange(
  from: string,
  to: string,
  selectedDays: WeekdayKey[]
): WeekdayKey[] {
  const allowed = weekdaysInDateRange(from, to);
  return selectedDays.filter((day) => allowed.has(day));
}

/** Create: today only. Edit: allow existing past start, but not picking before today when from is already today or later. */
export function minFromDateKey(todayKey: string, currentFrom: string, isEdit: boolean): string {
  if (!isEdit) return todayKey;
  if (!currentFrom) return todayKey;
  return currentFrom < todayKey ? currentFrom : todayKey;
}
