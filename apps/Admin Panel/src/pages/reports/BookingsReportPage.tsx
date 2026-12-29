import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { ReportsPageShell } from '../../components/reports/ReportsPageShell';
import { KpiStrip } from '../../components/ui/KpiStrip';
import { DataTable } from '../../components/ui/DataTable';
import { adminApi } from '../../api/client';
import { filtersToQuery } from '../../components/reports/reportFilters';
import type { ReportFilterState } from '../../components/reports/reportFilters';
import { formatDate } from '../../utils/formatters';

export const BookingsReportPage: React.FC = () => {
  const { t } = useTranslation(['reports', 'nav']);
  return (
  <ReportsPageShell
    title={t('bookingsTitle')}
    subtitle={t('bookingsSubtitle')}
    breadcrumb={[{ label: t('nav:breadcrumbReports'), to: '/reports' }, { label: t('nav:reports.bookingsShort') }]}
    supportsView
  >
    {({ filters, view }) => <BookingsBody filters={filters} view={view} />}
  </ReportsPageShell>
  );
};

function BookingsBody({ filters, view }: { filters: ReportFilterState; view: 'chart' | 'table' }) {
  const [data, setData] = useState<{
    kpis?: Record<string, unknown>;
    dailyTrend?: { date: string; count?: number; confirmed?: number; cancelled?: number }[];
    peakHours?: { hour: number; count: number }[];
    items?: Record<string, unknown>[];
  }>({});
  const [chartTab, setChartTab] = useState<'daily' | 'peak'>('daily');

  useEffect(() => {
    adminApi.getReportBookings(filtersToQuery(filters)).then(r => setData(r as typeof data)).catch(() => undefined);
  }, [filters]);

  const kpis = data.kpis ?? {};
  return (
    <>
      <KpiStrip
        items={[
          { title: 'Confirmed', value: String(kpis.confirmedBookings ?? 0) },
          { title: 'Cancelled', value: String(kpis.cancelledBookings ?? 0) },
          { title: 'Completed', value: String(kpis.completedBookings ?? 0) },
          { title: 'Upcoming', value: String(kpis.upcoming ?? 0) },
        ]}
      />
      {view === 'chart' ? (
        <div className="bg-white rounded-xl border border-slate-100 shadow-card p-4 h-72">
          <div className="flex gap-2 mb-3">
            {(['daily', 'peak'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setChartTab(t)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                  chartTab === t ? 'bg-navy-800 text-white' : 'text-slate-500 border border-slate-200'
                }`}
              >
                {t === 'daily' ? 'Daily trend' : 'Peak hours'}
              </button>
            ))}
          </div>
          <ResponsiveContainer width="100%" height="85%">
            {chartTab === 'daily' ? (
              <BarChart data={data.dailyTrend ?? []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="confirmed" fill="#102a43" name="Confirmed" stackId="a" />
                <Bar dataKey="cancelled" fill="#94a3b8" name="Cancelled" stackId="a" />
              </BarChart>
            ) : (
              <BarChart
                data={[...(data.peakHours ?? [])].sort((a, b) => a.hour - b.hour).map(r => ({
                  label: `${r.hour}:00`,
                  count: r.count,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#b07d26" name="Bookings" />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      ) : (
        <DataTable
          columns={[
            { key: 'id', header: 'ID' },
            { key: 'courtName', header: 'Court' },
            { key: 'memberName', header: 'Customer' },
            { key: 'startTime', header: 'Start', render: (v: unknown) => formatDate(String(v).slice(0, 10)) },
            { key: 'status', header: 'Status' },
          ]}
          data={(data.items ?? []) as never[]}
          keyField="id"
        />
      )}
    </>
  );
}
