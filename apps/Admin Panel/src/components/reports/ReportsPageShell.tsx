import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../ui/PageHeader';
import { ReportsSubNav } from './ReportsSubNav';
import { StickyToolbar } from '../ui/StickyToolbar';
import { FilterChipBar } from '../ui/FilterChipBar';
import { ReportFilterBar } from './ReportFilterBar';
import { ExportActions } from './ExportActions';
import {
  defaultReportFilters,
  type ReportFilterState,
} from './reportFilters';
import { loadStoredReportFilters, saveStoredReportFilters } from '../../utils/reportFilterStorage';
import {
  REPORT_DATE_PRESET_OPTIONS,
  getReportDateRange,
  todayYmd,
  type ReportDatePreset,
} from '../../utils/reportDatePresets';
import { useReportAccess } from '../../hooks/useReportAccess';

type Props = {
  title: string;
  subtitle?: string;
  breadcrumb?: { label: string; to?: string }[];
  children: (ctx: { filters: ReportFilterState; view: 'chart' | 'table' }) => React.ReactNode;
  showPaymentFilters?: boolean;
  supportsView?: boolean;
  variant?: 'hub' | 'detail';
};

export const ReportsPageShell: React.FC<Props> = ({
  title,
  subtitle,
  breadcrumb,
  children,
  showPaymentFilters = true,
  supportsView = true,
  variant = 'detail',
}) => {
  const { t } = useTranslation(['reports', 'common']);
  const access = useReportAccess();
  const [filters, setFilters] = useState<ReportFilterState>(() => loadStoredReportFilters() ?? defaultReportFilters());
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [datePreset, setDatePreset] = useState<ReportDatePreset>(variant === 'hub' ? 'today' : 'lastMonth');

  const persistFilters = useCallback((next: ReportFilterState) => {
    setFilters(next);
    saveStoredReportFilters(next);
  }, []);

  useEffect(() => {
    const stored = loadStoredReportFilters();
    if (stored) setFilters(stored);
  }, []);

  const applyPreset = (preset: ReportDatePreset) => {
    setDatePreset(preset);
    if (preset === 'custom') {
      setFiltersOpen(true);
      return;
    }
    const { start, end } = getReportDateRange(preset, todayYmd());
    persistFilters({ ...filters, dateFrom: start, dateTo: end });
  };

  const clearFilters = () => {
    const fresh = defaultReportFilters();
    persistFilters(fresh);
    setDatePreset(variant === 'hub' ? 'today' : 'lastMonth');
    setFiltersOpen(false);
  };

  const showExports = access.export;
  const isHub = variant === 'hub';

  return (
    <div className="space-y-4">
      <PageHeader title={title} subtitle={subtitle} breadcrumb={breadcrumb} />
      <ReportsSubNav />
      <StickyToolbar>
        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          {isHub ? (
            <div className="flex w-full min-w-0 flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-0.5 sm:w-auto sm:inline-flex sm:flex-nowrap">
              {REPORT_DATE_PRESET_OPTIONS.filter((o) => o.value !== 'custom').map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => applyPreset(o.value)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    datePreset === o.value ? 'bg-navy-800 text-white' : 'text-slate-500 hover:text-navy-800'
                  }`}
                >
                  {o.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setFiltersOpen((o) => !o)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  filtersOpen ? 'bg-slate-100 text-navy-800' : 'text-slate-500 hover:text-navy-800'
                }`}
              >
                {t('common:moreFilters')}
              </button>
            </div>
          ) : (
            <FilterChipBar
              filters={filters}
              showPaymentFilters={showPaymentFilters}
              onEdit={() => setFiltersOpen((o) => !o)}
              onClear={clearFilters}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {supportsView && !isHub ? (
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-white">
              {(['chart', 'table'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`px-3 py-1 text-xs font-semibold rounded-md ${
                    view === v ? 'bg-navy-800 text-white' : 'text-slate-500'
                  }`}
                  onClick={() => setView(v)}
                >
                  {v === 'chart' ? t('common:chart') : t('common:table')}
                </button>
              ))}
            </div>
          ) : null}
          {showExports ? <ExportActions filters={filters} /> : null}
        </div>
      </StickyToolbar>

      {filtersOpen ? (
        <div className="bg-white rounded-xl border border-slate-100 shadow-card p-4 -mt-2">
          <ReportFilterBar
            filters={filters}
            onChange={persistFilters}
            showPaymentFilters={showPaymentFilters}
            datePresets={!isHub}
            onPresetChange={setDatePreset}
          />
        </div>
      ) : null}

      {children({ filters, view })}
    </div>
  );
};
