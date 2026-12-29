import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ReportsPageShell } from '../../components/reports/ReportsPageShell';
import { KpiStrip } from '../../components/ui/KpiStrip';
import { filterReportNavItems, REPORT_NAV_ITEMS } from '../../components/reports/reportNavItems';
import { filtersToQuery, type ReportFilterState } from '../../components/reports/reportFilters';
import { adminApi } from '../../api/client';
import { adminQueryKeys } from '../../query/adminQueryKeys';
import { formatCurrency } from '../../utils/formatters';
import { useReportAccess } from '../../hooks/useReportAccess';

type HubTab = 'overview' | 'all';

export const ReportsHubPage: React.FC = () => {
  const { t } = useTranslation(['reports', 'common', 'nav']);

  const access = useReportAccess();
  const [tab, setTab] = useState<HubTab>('overview');

  const sectionLinks = filterReportNavItems(
    REPORT_NAV_ITEMS.filter((i) => i.path !== '/reports'),
    access.hasScope,
  );

  return (
    <ReportsPageShell
      title={t('hubTitle')}
      subtitle={t('hubSubtitle')}
      variant="hub"
      showPaymentFilters
    >
      {({ filters }) => (
        <HubContent
          tab={tab}
          setTab={setTab}
          filters={filters}
          sectionLinks={sectionLinks}
        />
      )}
    </ReportsPageShell>
  );
};

function HubContent({
  tab,
  setTab,
  filters,
  sectionLinks,
}: {
  tab: HubTab;
  setTab: (t: HubTab) => void;
  filters: ReportFilterState;
  sectionLinks: typeof REPORT_NAV_ITEMS;
}) {
  const { t } = useTranslation(['reports', 'nav']);
  const filterHash = filtersToQuery(filters).toString();
  const { data } = useQuery({
    queryKey: adminQueryKeys.reportDashboard(filterHash),
    queryFn: () => adminApi.getReportDashboard(filtersToQuery(filters)),
    staleTime: 5 * 60_000
  });
  const dash = (data as Record<string, number | string | null> | undefined) ?? {};

  return (
    <>
      <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-white w-fit">
        {(['overview', 'all'] as const).map((tabKey) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setTab(tabKey)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize ${
              tab === tabKey ? 'bg-navy-800 text-white' : 'text-slate-500'
            }`}
          >
            {tabKey === 'overview' ? t('tabOverview') : t('tabAllReports')}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <KpiStrip
          items={[
            { title: t('kpiRecognizedRevenueToday'), value: formatCurrency(Number(dash.todayRevenue ?? 0)) },
            { title: t('kpiOperationalBookings'), value: String(dash.todayBookings ?? 0) },
            { title: t('kpiCancelledToday'), value: String(dash.todayCancelledBookings ?? 0) },
            { title: t('kpiUtilizationToday'), value: `${dash.utilizationPercent ?? 0}%` },
          ]}
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sectionLinks.map((s) => {
            const Icon = s.icon;
            return (
              <Link
                key={s.path}
                to={s.path}
                className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white p-4 shadow-card hover:border-navy-200 transition"
              >
                <Icon className="w-5 h-5 text-navy-700" />
                <span className="font-semibold text-navy-800 text-sm">{t(s.labelKey, { ns: 'nav' })}</span>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
