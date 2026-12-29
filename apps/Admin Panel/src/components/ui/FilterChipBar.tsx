import React from 'react';
import { X, SlidersHorizontal } from 'lucide-react';
import type { ReportFilterState } from '../reports/reportFilters';

type Props = {
  filters: ReportFilterState;
  onEdit: () => void;
  onClear: () => void;
  showPaymentFilters?: boolean;
};

function activeCount(filters: ReportFilterState, showPayment: boolean): number {
  let n = 0;
  if (filters.courtIds.length) n += 1;
  if (filters.bookingStatus) n += 1;
  if (showPayment && filters.paymentStatus) n += 1;
  if (showPayment && filters.paymentMethod) n += 1;
  if (filters.search.trim()) n += 1;
  return n;
}

export const FilterChipBar: React.FC<Props> = ({
  filters,
  onEdit,
  onClear,
  showPaymentFilters = true,
}) => {
  const count = activeCount(filters, showPaymentFilters);
  const chips: string[] = [];
  if (filters.dateFrom && filters.dateTo) {
    chips.push(
      filters.dateFrom === filters.dateTo
        ? filters.dateFrom
        : `${filters.dateFrom} – ${filters.dateTo}`,
    );
  }
  if (filters.courtIds.length) chips.push('Court');
  if (filters.bookingStatus) chips.push('Booking status');
  if (showPaymentFilters && filters.paymentStatus) chips.push('Payment status');
  if (showPaymentFilters && filters.paymentMethod) chips.push('Payment method');
  if (filters.search.trim()) chips.push(`"${filters.search.trim().slice(0, 20)}${filters.search.length > 20 ? '…' : ''}"`);

  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      <button
        type="button"
        onClick={onEdit}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 hover:border-slate-300 transition-colors"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        Filters
        {count > 0 ? (
          <span className="rounded-full bg-navy-800 text-white text-[10px] px-1.5 py-0.5 min-w-[1.25rem] text-center">
            {count}
          </span>
        ) : null}
      </button>
      {chips.map((c) => (
        <span
          key={c}
          className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600"
        >
          {c}
        </span>
      ))}
      {count > 0 ? (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-navy-800"
        >
          <X className="w-3 h-3" />
          Clear
        </button>
      ) : null}
    </div>
  );
};
