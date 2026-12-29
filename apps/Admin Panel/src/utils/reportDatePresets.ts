export type ReportDatePreset = 'today' | 'last7days' | 'lastMonth' | 'mtd' | 'custom';

export const REPORT_DATE_PRESET_OPTIONS: { value: ReportDatePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'last7days', label: 'Last 7 days' },
  { value: 'mtd', label: 'Month to date' },
  { value: 'lastMonth', label: 'Last month' },
  { value: 'custom', label: 'Custom' },
];

function shiftYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const next = new Date(y, m - 1, d + deltaDays);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

export function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getReportDateRange(
  preset: ReportDatePreset,
  endYmd: string = todayYmd(),
  custom?: { from: string; to: string },
): { start: string; end: string } {
  switch (preset) {
    case 'today':
      return { start: endYmd, end: endYmd };
    case 'last7days':
      return { start: shiftYmd(endYmd, -6), end: endYmd };
    case 'mtd': {
      const [yStr, moStr] = endYmd.split('-');
      return { start: `${yStr}-${moStr}-01`, end: endYmd };
    }
    case 'lastMonth': {
      const [yStr, moStr] = endYmd.split('-');
      const firstThisMonth = `${yStr}-${moStr}-01`;
      const endPrevMonth = shiftYmd(firstThisMonth, -1);
      const [pyStr, pmStr] = endPrevMonth.split('-');
      return { start: `${pyStr}-${pmStr}-01`, end: endPrevMonth };
    }
    case 'custom':
      return custom ?? { start: endYmd, end: endYmd };
  }
}

export function presetLabel(preset: ReportDatePreset, range: { start: string; end: string }): string {
  if (preset === 'today') return 'Today';
  if (preset === 'last7days') return 'Last 7 days';
  if (preset === 'mtd') return 'Month to date';
  if (preset === 'lastMonth') return 'Last month';
  if (range.start === range.end) return range.start;
  return `${range.start} – ${range.end}`;
}
