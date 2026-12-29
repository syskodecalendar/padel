import React from 'react';
import { SearchAndFilterBar } from '../ui/SearchAndFilterBar';
import { Input } from '../ui/Input';
import type { ReportFilterState } from './reportFilters';
import { useAppData } from '../../context/AppDataContext';
import {
  REPORT_DATE_PRESET_OPTIONS,
  getReportDateRange,
  todayYmd,
  type ReportDatePreset,
} from '../../utils/reportDatePresets';

type Props = {
  filters: ReportFilterState;
  onChange: (next: ReportFilterState) => void;
  showPaymentFilters?: boolean;
  datePresets?: boolean;
  onPresetChange?: (preset: ReportDatePreset) => void;
};

export const ReportFilterBar: React.FC<Props> = ({
  filters,
  onChange,
  showPaymentFilters = true,
  datePresets = false,
  onPresetChange,
}) => {
  const { courts } = useAppData();
  const set = (patch: Partial<ReportFilterState>) => onChange({ ...filters, ...patch });

  const applyPreset = (preset: ReportDatePreset) => {
    onPresetChange?.(preset);
    if (preset === 'custom') return;
    const { start, end } = getReportDateRange(preset, todayYmd());
    onChange({ ...filters, dateFrom: start, dateTo: end });
  };

  return (
    <div className="space-y-3">
      {datePresets ? (
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Period</span>
          {REPORT_DATE_PRESET_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => applyPreset(o.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:border-slate-300 hover:bg-slate-50"
            >
              {o.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <Input
          type="date"
          value={filters.dateFrom}
          onChange={e => set({ dateFrom: e.target.value })}
          wrapperClassName="w-full min-w-0 sm:w-auto"
          className="w-full min-w-0 max-w-full text-sm sm:w-36"
        />
        <span className="text-center text-sm text-slate-400 sm:shrink-0">to</span>
        <Input
          type="date"
          value={filters.dateTo}
          onChange={e => set({ dateTo: e.target.value })}
          wrapperClassName="w-full min-w-0 sm:w-auto"
          className="w-full min-w-0 max-w-full text-sm sm:w-36"
        />
      </div>
      <SearchAndFilterBar
        searchValue={filters.search}
        onSearchChange={v => set({ search: v })}
        searchPlaceholder="Search bookings, customers..."
        filters={[
          {
            key: 'court',
            label: 'All courts',
            value: filters.courtIds[0] ?? '',
            onChange: v => set({ courtIds: v ? [v] : [] }),
            options: courts.map(c => ({ value: c.courtId, label: c.name }))
          },
          {
            key: 'bookingStatus',
            label: 'Booking status',
            value: filters.bookingStatus,
            onChange: v => set({ bookingStatus: v }),
            options: [
              { value: 'CONFIRMED', label: 'Confirmed' },
              { value: 'CANCELLED', label: 'Cancelled' },
              { value: 'COMPLETED', label: 'Completed' },
              { value: 'NO_SHOW', label: 'No show' }
            ]
          },
          ...(showPaymentFilters
            ? [
                {
                  key: 'paymentStatus',
                  label: 'Payment status',
                  value: filters.paymentStatus,
                  onChange: (v: string) => set({ paymentStatus: v }),
                  options: [
                    { value: 'PENDING', label: 'Pending' },
                    { value: 'CONFIRMED', label: 'Confirmed' },
                    { value: 'FAILED', label: 'Failed' },
                    { value: 'REFUNDED', label: 'Refunded' }
                  ]
                },
                {
                  key: 'paymentMethod',
                  label: 'Payment method',
                  value: filters.paymentMethod,
                  onChange: (v: string) => set({ paymentMethod: v }),
                  options: [
                    { value: 'ONLINE', label: 'Online' },
                    { value: 'CASH_ON_ARRIVAL', label: 'Cash on arrival' },
                    { value: 'CARD', label: 'Card' },
                    { value: 'BENEFIT_PAY', label: 'BenefitPay' },
                    { value: 'APPLE_PAY', label: 'Apple Pay' },
                    { value: 'GOOGLE_PAY', label: 'Google Pay' }
                  ]
                }
              ]
            : [])
        ]}
      />
    </div>
  );
};
