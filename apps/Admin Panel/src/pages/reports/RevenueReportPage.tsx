import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { ReportsPageShell } from '../../components/reports/ReportsPageShell';
import { KpiStrip } from '../../components/ui/KpiStrip';
import { DataTable } from '../../components/ui/DataTable';
import { adminApi } from '../../api/client';
import { filtersToQuery } from '../../components/reports/reportFilters';
import type { ReportFilterState } from '../../components/reports/reportFilters';
import { formatCurrency } from '../../utils/formatters';


type CourtRow = {
  courtName: string;
  recognizedRevenue?: number;
  revenue?: number;
  cancelledValue?: number;
  cancelledCount?: number;
};

export const RevenueReportPage: React.FC = () => {
  const { t } = useTranslation(['reports', 'nav']);
  return (
  <ReportsPageShell
    title={t('revenueTitle')}
    subtitle={t('revenueSubtitle')}
    breadcrumb={[{ label: t('nav:breadcrumbReports'), to: '/reports' }, { label: t('nav:reports.revenue') }]}
    supportsView
  >
    {({ filters, view }) => <RevenueBody filters={filters} view={view} />}
  </ReportsPageShell>
  );
};
function RevenueBody({ filters, view }: { filters: ReportFilterState; view: 'chart' | 'table' }) {
  const [data, setData] = useState<{
    kpis?: {
      grossRevenue?: number;
      netRevenue?: number;
      refundAmount?: number;
      discountAmount?: number;
      cancelledBookingValue?: number;
      cancelledBookingsCount?: number;
    };
    dailyTrend?: { date: string; revenue: number }[];
    courtRevenue?: CourtRow[];
  }>({});

  useEffect(() => {
    adminApi.getReportRevenue(filtersToQuery(filters)).then(r => setData(r as typeof data)).catch(() => undefined);
  }, [filters]);

  const k = data.kpis ?? {};
  const courtRows = (data.courtRevenue ?? []).map((c) => ({
    ...c,
    recognizedRevenue: c.recognizedRevenue ?? c.revenue ?? 0
  }));

  return (
    <>
      <KpiStrip
        items={[
          { title: 'Recognized (gross)', value: formatCurrency(k.grossRevenue ?? 0) },
          { title: 'Net', value: formatCurrency(k.netRevenue ?? 0) },
          { title: 'Refunds', value: formatCurrency(k.refundAmount ?? 0) },
          { title: 'Cancelled value', value: formatCurrency(k.cancelledBookingValue ?? 0) },
        ]}
      />
      {view === 'chart' ? (
        <div className="bg-white rounded-xl border border-slate-100 shadow-card p-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.dailyTrend ?? []}>
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis />
              <Tooltip formatter={(v: number) => formatCurrency(v)} />
              <Area type="monotone" dataKey="revenue" stroke="#102a43" fill="#627d98" fillOpacity={0.3} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <DataTable
          columns={[
            { key: 'courtName', header: 'Court' },
            {
              key: 'recognizedRevenue',
              header: 'Recognized (BHD)',
              render: (v: unknown) => formatCurrency(v as number)
            },
            {
              key: 'cancelledValue',
              header: 'Cancelled value (BHD)',
              render: (v: unknown) => formatCurrency(v as number)
            },
            { key: 'cancelledCount', header: 'Cancelled #' },
          ]}
          data={courtRows as never[]}
          keyField="courtName"
        />
      )}
    </>
  );
}
