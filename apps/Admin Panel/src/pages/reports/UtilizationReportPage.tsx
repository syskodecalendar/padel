import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { ReportsPageShell } from '../../components/reports/ReportsPageShell';
import { KpiStrip } from '../../components/ui/KpiStrip';
import { DataTable } from '../../components/ui/DataTable';
import { adminApi } from '../../api/client';
import { filtersToQuery } from '../../components/reports/reportFilters';
import type { ReportFilterState } from '../../components/reports/reportFilters';
import { UtilizationHeatmap } from '../../components/reports/UtilizationHeatmap';


export const UtilizationReportPage: React.FC = () => {
  const { t } = useTranslation(['reports', 'nav']);
  return (
  <ReportsPageShell
    title={t('utilizationTitle')}
    subtitle={t('utilizationSubtitle')}
    breadcrumb={[{ label: t('nav:breadcrumbReports'), to: '/reports' }, { label: t('nav:reports.utilizationShort') }]}
    showPaymentFilters={false}
    supportsView
  >
    {({ filters, view }) => <UtilBody filters={filters} view={view} />}
  </ReportsPageShell>
  );
};
function UtilBody({ filters, view }: { filters: ReportFilterState; view: 'chart' | 'table' }) {
  const [data, setData] = useState<{
    averageOccupancy?: number;
    mostBooked?: { courtName: string; occupancyPercent: number };
    courts?: { courtName: string; occupancyPercent: number; bookings: number }[];
    heatmap?: { dayOfWeek: number; hour: number; count: number }[];
  }>({});

  useEffect(() => {
    adminApi.getReportUtilization(filtersToQuery(filters)).then(r => setData(r as typeof data)).catch(() => undefined);
  }, [filters]);

  return (
    <>
      <KpiStrip
        items={[
          { title: 'Avg occupancy', value: `${data.averageOccupancy ?? 0}%` },
          { title: 'Most booked', value: data.mostBooked?.courtName ?? '—' },
          { title: 'Top occupancy', value: `${data.mostBooked?.occupancyPercent ?? 0}%` },
        ]}
      />
      <div className="bg-white rounded-xl border border-slate-100 shadow-card p-4">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Peak hours heatmap</p>
        <UtilizationHeatmap rows={data.heatmap} />
      </div>
      {view === 'chart' ? (
        <div className="bg-white rounded-xl border border-slate-100 shadow-card p-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.courts ?? []} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" domain={[0, 100]} />
              <YAxis type="category" dataKey="courtName" width={100} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="occupancyPercent" fill="#102a43" name="Occupancy %" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <DataTable
          columns={[
            { key: 'courtName', header: 'Court' },
            { key: 'bookings', header: 'Bookings' },
            { key: 'occupancyPercent', header: 'Occupancy %', render: (v: unknown) => `${v}%` },
          ]}
          data={(data.courts ?? []) as never[]}
          keyField="courtName"
        />
      )}
    </>
  );
}
