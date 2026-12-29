import { defaultReportFilters, type ReportFilterState } from '../components/reports/reportFilters';

const STORAGE_KEY = 'admin-report-filters';

export function loadStoredReportFilters(): ReportFilterState | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ReportFilterState;
    if (!parsed.dateFrom || !parsed.dateTo) return null;
    return {
      ...defaultReportFilters(),
      ...parsed,
      courtIds: Array.isArray(parsed.courtIds) ? parsed.courtIds : [],
    };
  } catch {
    return null;
  }
}

export function saveStoredReportFilters(filters: ReportFilterState): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
  } catch {
    /* ignore quota */
  }
}

export function clearStoredReportFilters(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
