import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ReportsPageShell } from '../../components/reports/ReportsPageShell';
import { KpiStrip } from '../../components/ui/KpiStrip';
import { DataTable } from '../../components/ui/DataTable';
import { adminApi } from '../../api/client';
import { filtersToQuery } from '../../components/reports/reportFilters';
import type { ReportFilterState } from '../../components/reports/reportFilters';
import { formatCurrency, formatDate } from '../../utils/formatters';


type OfferUsageRow = {
  offerId: string;
  title: string;
  status: string;
  discountType: string;
  bookings: number;
  discountGiven: number;
  revenue: number;
};

type RedemptionRow = {
  bookingId: string;
  offerTitle: string;
  customerName: string;
  courtName: string;
  date: string;
  discount: number;
  totalAmount: number;
  paymentStatus: string;
  bookingStatus: string;
};

export const OffersReportPage: React.FC = () => {
  const { t } = useTranslation(['reports', 'nav']);
  return (
  <ReportsPageShell
    title={t('offersTitle')}
    subtitle={t('offersSubtitle')}
    breadcrumb={[{ label: t('nav:breadcrumbReports'), to: '/reports' }, { label: t('nav:reports.offers') }]}
    showPaymentFilters
    supportsView={false}
  >
    {({ filters }) => <OffersBody filters={filters} />}
  </ReportsPageShell>
  );
};
function OffersBody({ filters }: { filters: ReportFilterState }) {
  const [data, setData] = useState<{
    kpis?: {
      totalRedemptions?: number;
      totalDiscountGiven?: number;
      attributedRevenue?: number;
      offersUsed?: number;
      activeOffers?: number;
    };
    offerUsage?: OfferUsageRow[];
    recentRedemptions?: RedemptionRow[];
  }>({});

  useEffect(() => {
    adminApi.getReportOffers(filtersToQuery(filters)).then(r => setData(r as typeof data)).catch(() => undefined);
  }, [filters]);

  const k = data.kpis ?? {};

  return (
    <>
      <KpiStrip
        items={[
          { title: 'Redemptions', value: String(k.totalRedemptions ?? 0) },
          { title: 'Discount given', value: formatCurrency(k.totalDiscountGiven ?? 0) },
          { title: 'Attributed revenue', value: formatCurrency(k.attributedRevenue ?? 0) },
          { title: 'Offers used', value: String(k.offersUsed ?? 0) },
          { title: 'Active offers', value: String(k.activeOffers ?? 0) },
        ]}
      />

      <h3 className="text-sm font-bold text-slate-600 uppercase">By offer</h3>
      <DataTable
        columns={[
          { key: 'title', header: 'Offer' },
          { key: 'status', header: 'Status' },
          {
            key: 'discountType',
            header: 'Type',
            render: (v: unknown) => String(v ?? '—').replace('_', ' '),
          },
          { key: 'bookings', header: 'Redemptions', sortable: true },
          {
            key: 'discountGiven',
            header: 'Discount (BHD)',
            render: (v: unknown) => formatCurrency(v as number),
            sortable: true,
          },
          {
            key: 'revenue',
            header: 'Revenue (BHD)',
            render: (v: unknown) => formatCurrency(v as number),
            sortable: true,
          },
        ]}
        data={(data.offerUsage ?? []) as never[]}
        keyField="offerId"
        emptyMessage="No offers configured for this club."
      />

      <h3 className="text-sm font-bold text-slate-600 uppercase mt-6">Recent redemptions</h3>
      <DataTable
        columns={[
          { key: 'offerTitle', header: 'Offer' },
          { key: 'customerName', header: 'Customer' },
          { key: 'courtName', header: 'Court' },
          {
            key: 'date',
            header: 'Booking date',
            render: (v: unknown) => formatDate(String(v).slice(0, 10)),
          },
          {
            key: 'discount',
            header: 'Discount',
            render: (v: unknown) => formatCurrency(v as number),
          },
          {
            key: 'totalAmount',
            header: 'Total',
            render: (v: unknown) => formatCurrency(v as number),
          },
          { key: 'paymentStatus', header: 'Payment' },
          { key: 'bookingStatus', header: 'Booking' },
        ]}
        data={(data.recentRedemptions ?? []) as never[]}
        keyField="bookingId"
        emptyMessage="No offer redemptions in the selected period."
      />
    </>
  );
}
