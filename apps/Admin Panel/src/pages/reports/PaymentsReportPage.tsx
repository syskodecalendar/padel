import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { ReportsPageShell } from '../../components/reports/ReportsPageShell';
import { DataTable } from '../../components/ui/DataTable';
import { adminApi } from '../../api/client';
import { filtersToQuery } from '../../components/reports/reportFilters';
import type { ReportFilterState } from '../../components/reports/reportFilters';
import { formatCurrency } from '../../utils/formatters';

const COLORS = ['#102a43', '#627d98', '#eab308', '#10b981', '#ef4444', '#8b5cf6'];

export const PaymentsReportPage: React.FC = () => {
  const { t } = useTranslation(['reports', 'nav']);
  return (
  <ReportsPageShell
    title={t('paymentsTitle')}
    subtitle={t('paymentsSubtitle')}
    breadcrumb={[{ label: t('nav:breadcrumbReports'), to: '/reports' }, { label: t('nav:reports.payments') }]}
    supportsView
  >
    {({ filters, view }) => <PaymentsBody filters={filters} view={view} />}
  </ReportsPageShell>
  );
};
function PaymentsBody({ filters, view }: { filters: ReportFilterState; view: 'chart' | 'table' }) {
  const [data, setData] = useState<{
    statusBreakdown?: { status: string; count: number; amount: number }[];
    items?: Record<string, unknown>[];
  }>({});

  useEffect(() => {
    adminApi.getReportPayments(filtersToQuery(filters)).then(r => setData(r as typeof data)).catch(() => undefined);
  }, [filters]);

  return view === 'chart' ? (
    <div className="bg-white rounded-xl border border-slate-100 shadow-card p-4 h-72">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data.statusBreakdown ?? []} dataKey="count" nameKey="status" cx="50%" cy="50%" outerRadius={100} label>
            {(data.statusBreakdown ?? []).map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip />
        </PieChart>
      </ResponsiveContainer>
    </div>
  ) : (
    <DataTable
      columns={[
        { key: 'id', header: 'Payment ID' },
        { key: 'status', header: 'Status' },
        { key: 'method', header: 'Method' },
        { key: 'amount', header: 'Amount', render: (v: unknown) => formatCurrency(v as number) },
        { key: 'customerName', header: 'Customer' },
      ]}
      data={(data.items ?? []) as never[]}
      keyField="id"
    />
  );
}
