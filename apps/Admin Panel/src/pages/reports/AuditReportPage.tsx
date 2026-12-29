import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ReportsPageShell } from '../../components/reports/ReportsPageShell';
import { DataTable } from '../../components/ui/DataTable';
import { adminApi } from '../../api/client';
import { filtersToQuery } from '../../components/reports/reportFilters';
import type { ReportFilterState } from '../../components/reports/reportFilters';
import { formatDate } from '../../utils/formatters';


export const AuditReportPage: React.FC = () => {
  const { t } = useTranslation(['reports', 'nav']);
  return (
  <ReportsPageShell
    title={t('auditTitle')}
    subtitle={t('auditSubtitle')}
    breadcrumb={[{ label: t('nav:breadcrumbReports'), to: '/reports' }, { label: t('nav:reports.auditShort') }]}
    showPaymentFilters={false}
    supportsView={false}
  >
    {({ filters }) => <AuditBody filters={filters} />}
  </ReportsPageShell>
  );
};

function AuditBody({ filters }: { filters: ReportFilterState }) {
  const [data, setData] = useState<{ items?: Record<string, unknown>[] }>({});

  useEffect(() => {
    adminApi.getReportAudit(filtersToQuery(filters)).then(r => setData(r as typeof data)).catch(() => undefined);
  }, [filters]);

  return (
    <DataTable
      columns={[
        { key: 'createdAt', header: 'Time', render: (v: unknown) => formatDate(String(v).slice(0, 10)) },
        { key: 'user', header: 'User' },
        { key: 'role', header: 'Role' },
        { key: 'action', header: 'Action' },
        { key: 'entityType', header: 'Entity' },
        { key: 'entityId', header: 'ID' },
      ]}
      data={(data.items ?? []) as never[]}
      keyField="createdAt"
    />
  );
}
