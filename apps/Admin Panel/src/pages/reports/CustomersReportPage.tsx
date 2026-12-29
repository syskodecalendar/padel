import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ReportsPageShell } from '../../components/reports/ReportsPageShell';
import { KpiStrip } from '../../components/ui/KpiStrip';
import { DataTable } from '../../components/ui/DataTable';
import { adminApi } from '../../api/client';
import { filtersToQuery } from '../../components/reports/reportFilters';
import type { ReportFilterState } from '../../components/reports/reportFilters';
import { formatCurrency, formatDate } from '../../utils/formatters';


export const CustomersReportPage: React.FC = () => {
  const { t } = useTranslation(['reports', 'nav']);
  return (
  <ReportsPageShell
    title={t('customersTitle')}
    subtitle={t('customersSubtitle')}
    breadcrumb={[{ label: t('nav:breadcrumbReports'), to: '/reports' }, { label: t('nav:reports.customers') }]}
    showPaymentFilters={false}
    supportsView={false}
  >
    {({ filters }) => <CustomersBody filters={filters} />}
  </ReportsPageShell>
  );
};
function CustomersBody({ filters }: { filters: ReportFilterState }) {
  const [data, setData] = useState<{
    kpis?: { totalRegistered?: number; newUsers?: number; activeUsers?: number; inactiveUsers?: number };
    items?: { name: string; email: string; bookings: number; spend: number; lastActive: string }[];
  }>({});

  useEffect(() => {
    adminApi.getReportCustomers(filtersToQuery(filters)).then(r => setData(r as typeof data)).catch(() => undefined);
  }, [filters]);

  const k = data.kpis ?? {};
  return (
    <>
      <KpiStrip
        items={[
          { title: 'Registered', value: String(k.totalRegistered ?? 0) },
          { title: 'New users', value: String(k.newUsers ?? 0) },
          { title: 'Active (30d)', value: String(k.activeUsers ?? 0) },
          { title: 'Inactive', value: String(k.inactiveUsers ?? 0) },
        ]}
      />
      <DataTable
        columns={[
          { key: 'name', header: 'Name' },
          { key: 'email', header: 'Email' },
          { key: 'bookings', header: 'Bookings' },
          { key: 'spend', header: 'Recognized spend (BHD)', render: (v: unknown) => formatCurrency(v as number) },
          { key: 'lastActive', header: 'Last active', render: (v: unknown) => formatDate(String(v).slice(0, 10)) },
        ]}
        data={(data.items ?? []) as never[]}
        keyField="email"
      />
    </>
  );
}
