import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Download,
  Pencil as Edit,
  DollarSign,
  CheckCircle,
  XCircle,
  ArrowDownLeft,
} from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { useBookingsQuery } from '../../query/useBookingsQuery';
import { usePaymentsQuery } from '../../query/usePaymentsQuery';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { StatCard } from '../../components/ui/Card';
import { SearchAndFilterBar } from '../../components/ui/SearchAndFilterBar';
import { PaymentStatusBadge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Drawer } from '../../components/ui/Drawer';
import { Input, Select } from '../../components/ui/Input';
import { formatCurrency, formatDate } from '../../utils/formatters';
import type { Payment, PaymentStatus, PaymentMethod } from '../../types';
import { adminApi } from '../../api/client';
const STATUSES: PaymentStatus[] = ['Pending', 'Confirmed', 'Cancelled', 'Failed', 'Refunded'];
const METHODS: PaymentMethod[] = ['Card', 'Cash', 'Bank Transfer', 'Online', 'BenefitPay'];

export const PaymentsPage: React.FC = () => {
  const { t } = useTranslation(['payments', 'common', 'nav']);

  const { payments, bookings, refreshPayments, refreshBookings, applyBookingsFromServer, applyPaymentsFromServer } = useAppData();
  const { showToast } = useToast();
  const bookingsQuery = useBookingsQuery(true);
  const paymentsQuery = usePaymentsQuery(true);

  useEffect(() => {
    if (bookingsQuery.data) applyBookingsFromServer(bookingsQuery.data);
  }, [bookingsQuery.data, applyBookingsFromServer]);

  useEffect(() => {
    if (paymentsQuery.data) applyPaymentsFromServer(paymentsQuery.data);
  }, [paymentsQuery.data, applyPaymentsFromServer]);

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterMethod, setFilterMethod] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [drawerPayment, setDrawerPayment] = useState<Payment | null>(null);
  const [markPaidNote, setMarkPaidNote] = useState('');
  const [markPaidLoading, setMarkPaidLoading] = useState(false);
  const [gatewayLogs, setGatewayLogs] = useState<unknown[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  useEffect(() => {
    if (!drawerPayment) {
      setGatewayLogs([]);
      return;
    }
    let cancelled = false;
    setLogsLoading(true);
    adminApi.getPaymentLogs(drawerPayment.paymentId)
      .then((rows) => {
        if (!cancelled) setGatewayLogs(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (!cancelled) setGatewayLogs([]);
      })
      .finally(() => {
        if (!cancelled) setLogsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [drawerPayment?.paymentId]);

  const stats = useMemo(() => {
    const confirmed = payments.filter(p => p.status === 'Confirmed');
    const cancelled = payments.filter(p => p.status === 'Cancelled');
    const failed = payments.filter(p => p.status === 'Failed');
    return {
      total: payments.reduce((s, p) => s + p.amount, 0),
      confirmedTotal: confirmed.reduce((s, p) => s + p.amount, 0),
      confirmedCount: confirmed.length,
      cancelledTotal: cancelled.reduce((s, p) => s + p.amount, 0),
      cancelledCount: cancelled.length,
      failed: failed.length,
    };
  }, [payments]);

  const filtered = useMemo(() => {
    return payments.filter(p => {
      const q = search.toLowerCase();
      if (q && !p.paymentId.toLowerCase().includes(q) && !p.customerName.toLowerCase().includes(q) && !p.transactionReference.toLowerCase().includes(q)) return false;
      if (filterStatus && p.status !== filterStatus) return false;
      if (filterMethod && p.method !== filterMethod) return false;
      if (filterDateFrom && p.paidDate && p.paidDate < filterDateFrom) return false;
      if (filterDateTo && p.paidDate && p.paidDate > filterDateTo) return false;
      return true;
    });
  }, [payments, search, filterStatus, filterMethod, filterDateFrom, filterDateTo]);

  const handleExport = () => showToast({ type: 'info', title: 'Export started', message: 'Your CSV report is being generated...' });

  const patchPaymentStatus = (p: Payment, next: PaymentStatus): Payment => {
    const today = new Date().toISOString().slice(0, 10);
    let paidDate = p.paidDate;
    if (next === 'Confirmed') paidDate = paidDate ?? today;
    else if (next === 'Failed') paidDate = undefined;
    else if (next === 'Cancelled') paidDate = paidDate ?? today;
    return { ...p, status: next, paidDate };
  };

  const handlePaymentStatusChange = async (next: PaymentStatus) => {
    if (!drawerPayment || drawerPayment.status === next) return;
    const updated = patchPaymentStatus(drawerPayment, next);
    const backendStatus = next === 'Pending'
      ? 'PENDING'
      : next === 'Failed'
        ? 'FAILED'
        : next === 'Cancelled'
          ? 'CANCELLED'
          : next === 'Refunded'
            ? 'REFUNDED'
            : 'CONFIRMED';
    try {
      await adminApi.patchPaymentStatus(drawerPayment.paymentId, backendStatus);
      await Promise.all([refreshPayments(), refreshBookings()]);
      setDrawerPayment(updated);
      showToast({ type: 'success', title: 'Status updated', message: `Payment marked as ${next}` });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to update payment', message });
    }
  };

  const handleMarkPaid = async () => {
    if (!drawerPayment || drawerPayment.status !== 'Pending') return;
    setMarkPaidLoading(true);
    try {
      const reason = markPaidNote.trim() || undefined;
      await adminApi.patchPaymentStatus(drawerPayment.paymentId, 'CONFIRMED', { reason });
      await Promise.all([refreshPayments(), refreshBookings()]);
      const updated = patchPaymentStatus(drawerPayment, 'Confirmed');
      setDrawerPayment(updated);
      setMarkPaidNote('');
      showToast({ type: 'success', title: 'Payment received', message: 'Marked as paid' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to mark paid', message });
    } finally {
      setMarkPaidLoading(false);
    }
  };

  const drawerBooking = drawerPayment ? bookings.find(b => b.bookingId === drawerPayment.bookingId) : null;

  const columns = [
    { key: 'paymentId', header: 'Payment ID', render: (v: unknown) => <span className="font-mono text-xs text-slate-500">{v as string}</span> },
    { key: 'bookingId', header: 'Booking ID', render: (v: unknown) => <span className="font-mono text-xs text-slate-500">{v as string}</span> },
    { key: 'customerName', header: 'Customer', render: (v: unknown) => <span className="font-medium">{v as string}</span>, sortable: true },
    { key: 'method', header: 'Method', render: (v: unknown) => <span className="text-slate-500">{v as string}</span> },
    { key: 'amount', header: 'Amount', render: (v: unknown) => <span className="font-semibold">{formatCurrency(v as number)}</span>, sortable: true },
    { key: 'status', header: 'Status', render: (v: unknown) => <PaymentStatusBadge status={v as PaymentStatus} /> },
    { key: 'paidDate', header: 'Paid Date', render: (v: unknown) => v ? formatDate(v as string) : <span className="text-slate-300">—</span>, sortable: true },
    {
      key: 'actions', header: 'Action', render: (_v: unknown, row: Payment) => (
        <button
          type="button"
          className="p-1.5 rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-navy-700"
          onClick={e => { e.stopPropagation(); setDrawerPayment(row as Payment); }}
          aria-label="Edit payment"
        >
          <Edit className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      )
    },
  ];

  const statusTimeline = (p: Payment) => {
    const finalized = p.status === 'Confirmed' || p.status === 'Cancelled' || p.status === 'Failed';
    const steps = [
      { label: 'Payment Initiated', date: p.createdAt, done: true },
      { label: 'Processing', date: p.createdAt, done: finalized },
      {
        label: p.status === 'Cancelled' ? 'Cancelled' : p.status === 'Failed' ? 'Failed' : 'Confirmed',
        date: p.paidDate || '',
        done: finalized,
      },
    ];
    return steps;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('title')}
        subtitle={t('subtitle', { count: payments.length })}
        actions={
          <Button variant="outline" size="sm" icon={<Download className="w-4 h-4" />} onClick={handleExport}>
            {t('common:export')}
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          className="bg-gradient-to-br from-white via-white to-navy-50/60 border-navy-100/80 shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
          accentBar="h-1 bg-gradient-to-r from-navy-700 via-navy-600 to-gold-500"
          sparkColor="#243b53"
          title={t('totalRevenue')}
          value={formatCurrency(stats.total)}
          subtitle={t('transactions', { count: payments.length })}
          icon={<DollarSign className="w-5 h-5 text-navy-700" strokeWidth={2.25} />}
          iconBg="bg-navy-100"
        />
        <StatCard
          className="bg-gradient-to-br from-white via-white to-emerald-50/50 border-emerald-100/70 shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
          accentBar="h-1 bg-gradient-to-r from-emerald-600 to-teal-500"
          sparkColor="#047857"
          title={t('confirmed')}
          value={formatCurrency(stats.confirmedTotal)}
          subtitle={t('settledPayments', { count: stats.confirmedCount })}
          icon={<CheckCircle className="w-5 h-5 text-emerald-600" strokeWidth={2.25} />}
          iconBg="bg-emerald-100"
        />
        <StatCard
          className="bg-gradient-to-br from-white via-white to-blue-50/45 border-blue-100/70 shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
          accentBar="h-1 bg-gradient-to-r from-blue-600 to-indigo-500"
          sparkColor="#1d4ed8"
          title="Cancelled"
          value={formatCurrency(stats.cancelledTotal)}
          subtitle={`${stats.cancelledCount} voided or refunded`}
          icon={<ArrowDownLeft className="w-5 h-5 text-blue-600" strokeWidth={2.25} />}
          iconBg="bg-blue-100"
        />
        <StatCard
          className="bg-gradient-to-br from-white via-white to-red-50/45 border-red-100/70 shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
          accentBar="h-1 bg-gradient-to-r from-red-600 to-rose-500"
          sparkColor="#b91c1c"
          title="Failed Payments"
          value={stats.failed}
          subtitle={stats.failed === 0 ? 'All clear' : 'Needs follow-up'}
          icon={<XCircle className="w-5 h-5 text-red-500" strokeWidth={2.25} />}
          iconBg="bg-red-100"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-100 shadow-card">
        <div className="p-4 border-b border-slate-100">
          <SearchAndFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search payment ID, customer, reference..."
            filters={[
              { key: 'status', label: 'All Statuses', options: STATUSES.map(s => ({ value: s, label: s })), value: filterStatus, onChange: setFilterStatus },
              { key: 'method', label: 'All Methods', options: METHODS.map(s => ({ value: s, label: s })), value: filterMethod, onChange: setFilterMethod },
            ]}
            rightContent={
              <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  type="date"
                  value={filterDateFrom}
                  onChange={e => setFilterDateFrom(e.target.value)}
                  wrapperClassName="w-full min-w-0 sm:w-auto"
                  className="w-full min-w-0 max-w-full text-sm sm:w-36"
                />
                <span className="text-center text-sm text-slate-300 sm:shrink-0">to</span>
                <Input
                  type="date"
                  value={filterDateTo}
                  onChange={e => setFilterDateTo(e.target.value)}
                  wrapperClassName="w-full min-w-0 sm:w-auto"
                  className="w-full min-w-0 max-w-full text-sm sm:w-36"
                />
              </div>
            }
          />
        </div>
        <DataTable
          columns={columns as never}
          data={filtered as never}
          keyField="paymentId"
          emptyMessage="No payments match your filters."
          onRowClick={row => setDrawerPayment(row as unknown as Payment)}
        />
      </div>

      {/* Payment Detail Drawer */}
      <Drawer
        isOpen={!!drawerPayment}
        onClose={() => setDrawerPayment(null)}
        title="Payment Details"
        subtitle={drawerPayment?.transactionReference}
      >
        {drawerPayment && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Payment ID', value: drawerPayment.paymentId },
                { label: 'Booking ID', value: drawerPayment.bookingId },
                { label: 'Customer', value: drawerPayment.customerName },
                { label: 'Method', value: drawerPayment.method },
                { label: 'Amount', value: formatCurrency(drawerPayment.amount) },
                { label: 'Paid Date', value: drawerPayment.paidDate ? formatDate(drawerPayment.paidDate) : '—' },
                ...(drawerPayment.trackId ? [{ label: 'Track ID', value: drawerPayment.trackId }] : []),
                ...(drawerPayment.referenceNumber ? [{ label: 'Reference #', value: drawerPayment.referenceNumber }] : []),
                ...(drawerPayment.provider ? [{ label: 'Provider', value: drawerPayment.provider }] : []),
                ...(drawerPayment.gatewayTransactionId ? [{ label: 'Gateway Tran ID', value: drawerPayment.gatewayTransactionId }] : []),
              ].map(s => (
                <div key={s.label} className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-400 mb-0.5">{s.label}</p>
                  <p className="text-sm font-semibold text-navy-800 font-mono">{s.value}</p>
                </div>
              ))}
            </div>

            {drawerPayment.status === 'Pending' ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 space-y-3">
                <p className="text-sm font-semibold text-amber-900">Cash on arrival — payment pending</p>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Note when marking paid (optional)
                </label>
                <textarea
                  className="w-full min-h-[72px] rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  value={markPaidNote}
                  onChange={e => setMarkPaidNote(e.target.value)}
                  placeholder="e.g. Paid at reception, receipt #123"
                  disabled={markPaidLoading}
                />
                <Button variant="primary" size="sm" onClick={handleMarkPaid} loading={markPaidLoading}>
                  Mark as paid
                </Button>
              </div>
            ) : null}

            <div>
              <Select
                label="Status"
                id="payment-drawer-status"
                options={STATUSES.map(s => ({ value: s, label: s }))}
                value={drawerPayment.status}
                onChange={e => handlePaymentStatusChange(e.target.value as PaymentStatus)}
                className="font-medium"
              />
              <p className="text-[11px] text-slate-400 mt-1.5">Updates the payment immediately for this record.</p>
            </div>

            {/* Booking reference */}
            {drawerBooking && (
              <div className="border border-slate-100 rounded-xl p-4 bg-slate-50">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Booking Reference</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div><span className="text-slate-400">Court:</span> <span className="font-medium">{drawerBooking.courtName}</span></div>
                  <div><span className="text-slate-400">Date:</span> <span className="font-medium">{formatDate(drawerBooking.date)}</span></div>
                  <div><span className="text-slate-400">Time:</span> <span className="font-medium">{drawerBooking.startTime}–{drawerBooking.endTime}</span></div>
                </div>
              </div>
            )}

            {(drawerPayment.gatewayMetadata || drawerPayment.transactionMeta || gatewayLogs.length > 0) && (
              <div className="border border-slate-100 rounded-xl p-4 bg-slate-50 space-y-3">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Gateway audit</p>
                {(drawerPayment.gatewayMetadata || drawerPayment.transactionMeta) ? (
                  <pre className="max-h-40 overflow-auto rounded-lg bg-white p-3 text-[10px] text-slate-600">
                    {JSON.stringify(drawerPayment.gatewayMetadata ?? drawerPayment.transactionMeta, null, 2)}
                  </pre>
                ) : null}
                {logsLoading ? (
                  <p className="text-xs text-slate-400">Loading gateway logs…</p>
                ) : gatewayLogs.length > 0 ? (
                  <pre className="max-h-48 overflow-auto rounded-lg bg-white p-3 text-[10px] text-slate-600">
                    {JSON.stringify(gatewayLogs, null, 2)}
                  </pre>
                ) : null}
              </div>
            )}

            {/* Status Timeline */}
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">Transaction Timeline</p>
              <div className="space-y-3">
                {statusTimeline(drawerPayment).map((step, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${step.done ? 'bg-navy-800' : 'bg-slate-200'}`}>
                      <div className="w-2 h-2 rounded-full bg-white" />
                    </div>
                    <div>
                      <p className={`text-sm font-medium ${step.done ? 'text-navy-800' : 'text-slate-400'}`}>{step.label}</p>
                      {step.date && step.done && <p className="text-xs text-slate-400">{formatDate(step.date)}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
