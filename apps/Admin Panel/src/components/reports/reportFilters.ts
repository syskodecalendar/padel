export type ReportFilterState = {
  dateFrom: string;
  dateTo: string;
  courtIds: string[];
  bookingStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  search: string;
};

export function defaultReportFilters(): ReportFilterState {
  const to = new Date();
  const from = new Date();
  from.setMonth(from.getMonth() - 1);
  return {
    dateFrom: from.toISOString().slice(0, 10),
    dateTo: to.toISOString().slice(0, 10),
    courtIds: [],
    bookingStatus: '',
    paymentStatus: '',
    paymentMethod: '',
    search: ''
  };
}

export function filtersToQuery(f: ReportFilterState, extra: Record<string, string> = {}) {
  const params = new URLSearchParams();
  if (f.dateFrom) params.set('from', f.dateFrom);
  if (f.dateTo) params.set('to', f.dateTo);
  if (f.courtIds.length) params.set('courtIds', f.courtIds.join(','));
  if (f.bookingStatus) params.set('bookingStatus', f.bookingStatus);
  if (f.paymentStatus) params.set('paymentStatus', f.paymentStatus);
  if (f.paymentMethod) params.set('paymentMethod', f.paymentMethod);
  if (f.search) params.set('search', f.search);
  for (const [k, v] of Object.entries(extra)) {
    if (v) params.set(k, v);
  }
  return params;
}
