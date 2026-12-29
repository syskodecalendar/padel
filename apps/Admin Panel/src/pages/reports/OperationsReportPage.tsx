import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ReportsPageShell } from '../../components/reports/ReportsPageShell';
import { DataTable } from '../../components/ui/DataTable';
import { adminApi } from '../../api/client';
import { filtersToQuery } from '../../components/reports/reportFilters';
import type { ReportFilterState } from '../../components/reports/reportFilters';
import { formatDate } from '../../utils/formatters';


export const OperationsReportPage: React.FC = () => {
  const { t } = useTranslation(['reports', 'nav']);
  return (
  <ReportsPageShell
    title={t('operationsTitle')}
    subtitle={t('operationsSubtitle')}
    breadcrumb={[{ label: t('nav:breadcrumbReports'), to: '/reports' }, { label: t('nav:reports.operations') }]}
    showPaymentFilters={false}
    supportsView={false}
  >
    {({ filters }) => <OpsBody filters={filters} />}
  </ReportsPageShell>
  );
};
function OpsBody({ filters }: { filters: ReportFilterState }) {
  const [data, setData] = useState<{
    slotBlocks?: { courtName: string; blockDate: string; reason: string }[];
    equipmentRentals?: { name: string; quantity: number }[];
    equipmentSales?: { name: string; packs: number }[];
  }>({});

  useEffect(() => {
    adminApi.getReportOperations(filtersToQuery(filters)).then(r => setData(r as typeof data)).catch(() => undefined);
  }, [filters]);

  return (
    <>
      <h3 className="text-sm font-bold text-slate-600 uppercase">Court blocks</h3>
      <DataTable
        columns={[
          { key: 'courtName', header: 'Court' },
          { key: 'blockDate', header: 'Date', render: (v: unknown) => formatDate(String(v).slice(0, 10)) },
          { key: 'reason', header: 'Reason' },
        ]}
        data={(data.slotBlocks ?? []) as never[]}
        keyField="courtName"
      />
      <h3 className="text-sm font-bold text-slate-600 uppercase mt-4">Equipment rentals</h3>
      <DataTable
        columns={[
          { key: 'name', header: 'Equipment' },
          { key: 'quantity', header: 'Qty' },
        ]}
        data={(data.equipmentRentals ?? []) as never[]}
        keyField="name"
      />
      <h3 className="text-sm font-bold text-slate-600 uppercase mt-4">Equipment sales</h3>
      <DataTable
        columns={[
          { key: 'name', header: 'Equipment' },
          { key: 'packs', header: 'Packs' },
        ]}
        data={(data.equipmentSales ?? []) as never[]}
        keyField="name"
      />
    </>
  );
}
