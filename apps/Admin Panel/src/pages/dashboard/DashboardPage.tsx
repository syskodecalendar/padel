import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen, DollarSign, XCircle,
  Eye, Calendar, AlertTriangle, TrendingUp, ChevronRight, ChevronDown,
  ClipboardList, Banknote,
} from 'lucide-react';
import { QuickLinksBar } from '../../components/ui/QuickLinksBar';
import { StatCardCompact } from '../../components/ui/Card';
import { useReportAccess } from '../../hooks/useReportAccess';
import { filterReportNavItems, REPORT_NAV_ITEMS } from '../../components/reports/reportNavItems';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { StatCard } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { BookingStatusBadge, PaymentStatusBadge } from '../../components/ui/Badge';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { useReportDashboardQuery } from '../../query/useReportDashboardQuery';
import type { Booking, Payment } from '../../types';
import { DemoDataButton } from '../growth/DemoDataButton';

export type DashboardDatePreset = 'today' | 'last7days' | 'lastMonth' | 'last6months' | 'lastYear' | 'custom';

export const DASHBOARD_DATE_PRESET_OPTIONS: { value: DashboardDatePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'last7days', label: 'Last 7 days' },
  { value: 'lastMonth', label: 'Last month' },
  { value: 'last6months', label: 'Last 6 months' },
  { value: 'lastYear', label: 'Last year' },
  { value: 'custom', label: 'Custom range' },
];

/** Calendar shift using local date arithmetic (booking/payment dates are YYYY-MM-DD). */
function shiftYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const next = new Date(y, m - 1, d + deltaDays);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

export function getDashboardDateRange(preset: DashboardDatePreset, endYmd: string): { start: string; end: string } {
  switch (preset) {
    case 'today':
      return { start: endYmd, end: endYmd };
    case 'last7days':
      return { start: shiftYmd(endYmd, -6), end: endYmd };
    case 'lastMonth': {
      const [yStr, moStr] = endYmd.split('-');
      const firstThisMonth = `${yStr}-${moStr}-01`;
      const endPrevMonth = shiftYmd(firstThisMonth, -1);
      const [pyStr, pmStr] = endPrevMonth.split('-');
      const startPrevMonth = `${pyStr}-${pmStr}-01`;
      return { start: startPrevMonth, end: endPrevMonth };
    }
    case 'last6months': {
      const [yStr, moStr] = endYmd.split('-');
      const y = Number(yStr);
      const mo = Number(moStr);
      let sy = y;
      let sm = mo - 5;
      while (sm < 1) {
        sm += 12;
        sy -= 1;
      }
      return { start: `${sy}-${String(sm).padStart(2, '0')}-01`, end: endYmd };
    }
    case 'lastYear': {
      const cy = Number(endYmd.slice(0, 4));
      const prev = cy - 1;
      return { start: `${prev}-01-01`, end: `${prev}-12-31` };
    }
    case 'custom':
      return { start: endYmd, end: endYmd };
  }
}

function isoDatePrefix(iso?: string | null): string | null {
  if (!iso) return null;
  return iso.slice(0, 10);
}

function bookingInRange(b: Booking, start: string, end: string): boolean {
  return b.date >= start && b.date <= end;
}

function paymentPaidInRange(p: Payment, start: string, end: string): boolean {
  if (p.status !== 'Confirmed') return false;
  const d = isoDatePrefix(p.paidDate);
  return d !== null && d >= start && d <= end;
}

function paymentFailedInRange(p: Payment, start: string, end: string): boolean {
  if (p.status !== 'Failed') return false;
  const d = isoDatePrefix(p.createdAt);
  return d !== null && d >= start && d <= end;
}

/** Inclusive calendar days [start..end], YYYY-MM-DD. */
function eachDayInclusive(start: string, end: string): string[] {
  const days: string[] = [];
  let cur = start;
  while (cur <= end) {
    days.push(cur);
    if (cur === end) break;
    cur = shiftYmd(cur, 1);
  }
  return days;
}

/** YYYY-MM from any YYYY-MM-DD. */
function monthYmFromYmd(ymd: string): string {
  return ymd.slice(0, 7);
}

/** Months from ymStart to ymEnd inclusive (YYYY-MM strings). */
function eachCalendarMonthYm(ymStart: string, ymEnd: string): { key: string; label: string }[] {
  const sy = Number(ymStart.slice(0, 4));
  const sm = Number(ymStart.slice(5, 7));
  const ey = Number(ymEnd.slice(0, 4));
  const em = Number(ymEnd.slice(5, 7));
  const out: { key: string; label: string }[] = [];
  let y = sy;
  let m = sm;
  while (y < ey || (y === ey && m <= em)) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    const label = new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
    out.push({ key, label });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

function shortWeekdayDayLabel(ymd: string): string {
  const [yy, mm, dd] = ymd.split('-').map(Number);
  return new Date(yy, mm - 1, dd).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function compactDayLabel(ymd: string): string {
  return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
}

function buildRevenueChartSeries(
  payments: Payment[],
  dateRange: { start: string; end: string }
): { label: string; revenue: number }[] {
  const paid = payments.filter(p => paymentPaidInRange(p, dateRange.start, dateRange.end));

  if (dateRange.start === dateRange.end) {
    return [{ label: shortWeekdayDayLabel(dateRange.start), revenue: paid.reduce((s, p) => s + p.amount, 0) }];
  }

  const dayList = eachDayInclusive(dateRange.start, dateRange.end);
  if (dayList.length <= 31) {
    const shorten = dayList.length > 14;
    return dayList.map(day => ({
      label: shorten ? compactDayLabel(day) : shortWeekdayDayLabel(day),
      revenue: paid.reduce((s, p) => (isoDatePrefix(p.paidDate) === day ? s + p.amount : s), 0),
    }));
  }

  const months = eachCalendarMonthYm(monthYmFromYmd(dateRange.start), monthYmFromYmd(dateRange.end));
  return months.map(({ key, label }) => ({
    label,
    revenue: paid.reduce((s, p) => {
      const d = isoDatePrefix(p.paidDate);
      return d && d.slice(0, 7) === key ? s + p.amount : s;
    }, 0),
  }));
}

export const DashboardPage: React.FC = () => {
  const { t } = useTranslation(['dashboard', 'common', 'nav']);

  const { user } = useAuth();
  const { bookings, courts, courtSlots, payments, members, equipment } = useAppData();
  const navigate = useNavigate();
  const reportAccess = useReportAccess();

  const [datePreset, setDatePreset] = useState<DashboardDatePreset>('today');
  const [moreMetricsOpen, setMoreMetricsOpen] = useState(false);
  const [sideTab, setSideTab] = useState<'alerts' | 'upcoming'>('alerts');
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const bahrainToday = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Bahrain' });
  const [customFromDate, setCustomFromDate] = useState<string>(bahrainToday);
  const [customToDate, setCustomToDate] = useState<string>(bahrainToday);
  const [customRangeOpen, setCustomRangeOpen] = useState(false);
  const [draftFromDate, setDraftFromDate] = useState<string>(bahrainToday);
  const [draftToDate, setDraftToDate] = useState<string>(bahrainToday);
  type DashboardMetrics = {
    todayRevenue?: number;
    todayBookings?: number;
    utilizationPercent?: number;
    monthlyRevenue?: number;
    totalCustomers?: number;
    pendingRefunds?: number;
    failedPayments?: number;
    peakHourLabel?: string;
    topCourt?: { name: string };
    periodBookings?: number | null;
    periodRevenue?: number | null;
    todayCancelledBookings?: number;
    cancelledBookingValueMtd?: number;
    refundedRevenueMtd?: number;
  };

  const dateRange = useMemo(
    () => {
      if (datePreset !== 'custom') return getDashboardDateRange(datePreset, bahrainToday);
      const from = customFromDate || bahrainToday;
      const to = customToDate || bahrainToday;
      return from <= to ? { start: from, end: to } : { start: to, end: from };
    },
    [datePreset, bahrainToday, customFromDate, customToDate]
  );

  const dashboardParams = useMemo(
    () => new URLSearchParams({ from: dateRange.start, to: dateRange.end }),
    [dateRange.start, dateRange.end]
  );
  const { data: dashboardData } = useReportDashboardQuery(dashboardParams);
  const apiDash = (dashboardData as DashboardMetrics | undefined) ?? null;

  const openCustomRangeModal = () => {
    setDraftFromDate(customFromDate || bahrainToday);
    setDraftToDate(customToDate || bahrainToday);
    setCustomRangeOpen(true);
  };

  const applyCustomRange = () => {
    const from = draftFromDate || bahrainToday;
    const to = draftToDate || bahrainToday;
    if (from <= to) {
      setCustomFromDate(from);
      setCustomToDate(to);
    } else {
      setCustomFromDate(to);
      setCustomToDate(from);
    }
    setDatePreset('custom');
    setCustomRangeOpen(false);
  };

  const rangeSummary = useMemo(() => {
    if (dateRange.start === dateRange.end) return formatDate(dateRange.start);
    return `${formatDate(dateRange.start)} – ${formatDate(dateRange.end)}`;
  }, [dateRange.start, dateRange.end]);

  const stats = useMemo(() => {
    const periodBookings = bookings.filter(
      b => bookingInRange(b, dateRange.start, dateRange.end) && b.status !== 'Cancelled'
    );
    const activeCourts = courts.filter(c => c.status === 'Active');
    const blockedSlots = courtSlots.filter(s => s.isBlocked || !s.isActive).length;
    const totalSlots = courtSlots.length;
    const blockedSlotPercent = totalSlots > 0 ? Math.round((blockedSlots / totalSlots) * 100) : 0;
    const revenue = payments
      .filter(p => paymentPaidInRange(p, dateRange.start, dateRange.end))
      .reduce((sum, p) => sum + p.amount, 0);
    const failedPayments = payments.filter(p =>
      paymentFailedInRange(p, dateRange.start, dateRange.end)
    );
    const activeMembers = members.filter(m => m.status === 'Active');
    return { periodBookings, activeCourts, blockedSlots, totalSlots, blockedSlotPercent, revenue, failedPayments, activeMembers };
  }, [bookings, courts, courtSlots, payments, members, dateRange]);

  const recentBookings = useMemo(() => {
    return [...bookings]
      .filter(b => bookingInRange(b, dateRange.start, dateRange.end))
      .sort((a, b) => {
        const byDate = b.date.localeCompare(a.date);
        return byDate !== 0 ? byDate : b.bookingId.localeCompare(a.bookingId);
      })
      .slice(0, 5);
  }, [bookings, dateRange]);

  const upcomingBookings = useMemo(() => {
    return [...bookings]
      .filter(b => b.date >= bahrainToday && b.status !== 'Cancelled')
      .sort((a, b) =>
        a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)
      )
      .slice(0, 4);
  }, [bookings, bahrainToday]);

  const revenueChartData = useMemo(
    () => buildRevenueChartSeries(payments, dateRange),
    [payments, dateRange]
  );

  const courtUtilizationChartData = useMemo(() => {
    const inPeriod = bookings.filter(
      b => bookingInRange(b, dateRange.start, dateRange.end) && b.status !== 'Cancelled'
    );
    const counts = courts.map(c => inPeriod.filter(b => b.courtId === c.courtId).length);
    const peak = Math.max(1, ...counts);
    return courts.map((c, i) => ({
      courtName: c.name,
      utilization: Math.min(100, Math.round((counts[i] / peak) * 100)),
    }));
  }, [bookings, courts, dateRange]);

  const bhTimeRaw = now.toLocaleTimeString('en-BH', { timeZone: 'Asia/Bahrain', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  const timeMatch = bhTimeRaw.match(/^(\d{1,2}:\d{2}):(\d{2})\s*(AM|PM)$/i);
  const timeHHMM  = timeMatch ? timeMatch[1] : '--:--';
  const timeSS    = timeMatch ? timeMatch[2] : '--';
  const timeAmPm  = timeMatch ? timeMatch[3].toUpperCase() : '';

  const bhDayName = now.toLocaleDateString('en-BH', { timeZone: 'Asia/Bahrain', weekday: 'long' });

  const bhHour = Number(now.toLocaleString('en-GB', { timeZone: 'Asia/Bahrain', hour: 'numeric', hour12: false }));
  const greeting = bhHour < 12 ? t('common:greetings.goodMorning') : bhHour < 17 ? t('common:greetings.goodAfternoon') : t('common:greetings.goodEvening');

  const quickLinks = useMemo(() => {
    const base = [
      { path: '/schedule', label: t('quickSchedule'), icon: Calendar },
      { path: '/bookings', label: t('quickBookings'), icon: ClipboardList },
      { path: '/payments', label: t('quickPayments'), icon: Banknote },
      { path: '/reports', label: t('quickReports'), icon: TrendingUp },
    ];
    const reportShortcuts = filterReportNavItems(
      REPORT_NAV_ITEMS.filter((i) => i.path !== '/reports').slice(0, 3),
      reportAccess.hasScope,
    ).map((i) => ({ path: i.path, label: t(i.shortLabelKey ?? i.labelKey, { ns: 'nav' }), icon: i.icon }));
    return [...base, ...reportShortcuts];
  }, [reportAccess, t]);
  const firstName = user?.name?.split(' ')[0] || t('common:greetings.there');
  const alerts = useMemo(() => {
    const list = [];
    const failedPayments = payments.filter(p => p.status === 'Failed').length;
    if (failedPayments > 0) list.push({ type: 'error', msg: t('alertFailedPayments', { count: failedPayments }) });
    const lowStock = equipment.filter(e => e.available <= e.lowStockThreshold).length;
    if (lowStock > 0) list.push({ type: 'warning', msg: t('alertLowStock', { count: lowStock }) });
    const maintenanceCourts = courts.filter(c => c.status === 'Maintenance').length;
    if (maintenanceCourts > 0) list.push({ type: 'info', msg: t('alertMaintenanceCourts', { count: maintenanceCourts }) });
    return list;
  }, [payments, equipment, courts, t]);

  const failedPaymentBookingIds = useMemo(
    () => new Set(payments.filter(p => p.status === 'Failed').map(p => p.bookingId)),
    [payments]
  );

  const recentBookingStatusCell = (b: Booking) => {
    if (b.paymentStatus === 'Failed' || failedPaymentBookingIds.has(b.bookingId)) {
      return <PaymentStatusBadge status="Failed" />;
    }
    if (b.status === 'Cancelled') {
      return <BookingStatusBadge status="Cancelled" />;
    }
    if (b.status === 'Completed') {
      return <BookingStatusBadge status="Completed" />;
    }
    return <BookingStatusBadge status="Confirmed" />;
  };

  const utilizationPrimary =
    datePreset === 'today' && apiDash?.utilizationPercent != null
      ? `${apiDash.utilizationPercent}%`
      : `${stats.blockedSlotPercent}%`;

  const utilizationTitle =
    datePreset === 'today' && apiDash?.utilizationPercent != null
      ? 'Court utilization'
      : 'Blocked Slot %';

  return (
    <div className="space-y-4">
      {/* Compact dashboard toolbar */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-card overflow-hidden">
        <div className="h-[3px]" style={{ background: 'linear-gradient(90deg, #b07d26 0%, #fdc425 40%, transparent 100%)' }} />
        <div className="flex flex-col gap-3 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between lg:py-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-700/90 leading-none">
              {bhDayName} · {timeHHMM}:{timeSS} {timeAmPm} BHT
            </p>
            <h1 className="font-display text-xl font-bold text-navy-900 leading-tight tracking-tight mt-1 sm:text-2xl">
              {greeting}, {firstName}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {user?.role} · {rangeSummary}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <DemoDataButton />
            <Button variant="outline" size="sm" icon={<Calendar className="w-4 h-4" />} onClick={() => navigate('/schedule')}>
              Schedule
            </Button>
            <Button variant="gold" size="sm" icon={<Eye className="w-4 h-4" />} onClick={() => navigate('/bookings')}>
              Bookings
            </Button>
            <div className="relative w-[11rem] shrink-0">
              <select
                id="dashboard-date-preset"
                value={datePreset}
                onChange={e => {
                  const next = e.target.value as DashboardDatePreset;
                  if (next === 'custom') {
                    openCustomRangeModal();
                    return;
                  }
                  setDatePreset(next);
                  setCustomRangeOpen(false);
                }}
                className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-xs font-semibold text-navy-900 shadow-sm outline-none ring-gold-500/30 transition-colors hover:border-slate-300 focus:ring-2"
                aria-label="Reporting period"
              >
                {DASHBOARD_DATE_PRESET_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" strokeWidth={2.25} aria-hidden />
            </div>
            {datePreset === 'custom' && (
              <button
                type="button"
                onClick={openCustomRangeModal}
                className="h-9 shrink-0 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50"
              >
                Edit range
              </button>
            )}
          </div>
        </div>
        <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 sm:px-5">
          <QuickLinksBar links={quickLinks} />
        </div>
      </div>

      <Modal
        isOpen={customRangeOpen}
        onClose={() => {
          setCustomRangeOpen(false);
          if (datePreset !== 'custom') setDatePreset('today');
        }}
        title="Custom reporting range"
        subtitle="Choose start and end dates for dashboard metrics."
        size="sm"
        footer={(
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setCustomRangeOpen(false);
                if (datePreset !== 'custom') setDatePreset('today');
              }}
            >
              Cancel
            </Button>
            <Button type="button" variant="gold" onClick={applyCustomRange}>
              Apply Range
            </Button>
          </>
        )}
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="dashboard-from-date-modal" className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 mb-1.5">
              From
            </label>
            <input
              id="dashboard-from-date-modal"
              type="date"
              value={draftFromDate}
              max={draftToDate || undefined}
              onChange={e => setDraftFromDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-navy-900 shadow-sm outline-none ring-gold-500/30 transition-colors hover:border-slate-300 focus:ring-2"
            />
          </div>
          <div>
            <label htmlFor="dashboard-to-date-modal" className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 mb-1.5">
              To
            </label>
            <input
              id="dashboard-to-date-modal"
              type="date"
              value={draftToDate}
              min={draftFromDate || undefined}
              onChange={e => setDraftToDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-navy-900 shadow-sm outline-none ring-gold-500/30 transition-colors hover:border-slate-300 focus:ring-2"
            />
          </div>
        </div>
      </Modal>

      {/* Primary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title={datePreset === 'today' ? "Today's bookings" : 'Operational bookings'}
          value={apiDash?.periodBookings ?? stats.periodBookings.length}
          onClick={() => navigate('/bookings')}
          icon={<BookOpen className="w-5 h-5" style={{ color: '#b07d26' }} />}
          iconBg="bg-amber-50"
          subtitle="Excludes cancelled"
          sparkData={[1, 3, 2, 5, 3, 4, stats.periodBookings.length]}
          sparkColor="#b07d26"
        />
        <StatCard
          title="Recognized revenue"
          value={formatCurrency(apiDash?.periodRevenue ?? stats.revenue, 'BHD', 3)}
          onClick={() => navigate('/payments')}
          icon={<DollarSign className="w-5 h-5" style={{ color: '#059669' }} />}
          iconBg="bg-emerald-50"
          subtitle="Confirmed payments only"
          sparkData={[1200, 1800, 1500, 2400, 2000, 1900, stats.revenue]}
          sparkColor="#059669"
        />
        <StatCard
          title="Failed Payments"
          value={stats.failedPayments.length}
          onClick={() => navigate('/payments')}
          icon={<XCircle className="w-5 h-5" style={{ color: '#dc2626' }} />}
          iconBg="bg-red-50"
          subtitle={
            stats.failedPayments.length === 0
              ? `None in period`
              : formatCurrency(stats.failedPayments.reduce((s, p) => s + p.amount, 0), 'BHD', 3)
          }
          sparkData={[4, 3, 2, 5, 2, 1, stats.failedPayments.length]}
          sparkColor="#dc2626"
        />
        <StatCard
          title={utilizationTitle}
          value={utilizationPrimary}
          onClick={() => navigate(datePreset === 'today' ? '/reports/utilization' : '/schedule')}
          icon={<TrendingUp className="w-5 h-5" style={{ color: '#0d9488' }} />}
          iconBg="bg-teal-50"
          subtitle={
            datePreset === 'today' && apiDash?.utilizationPercent != null
              ? 'Today'
              : `${stats.blockedSlots}/${stats.totalSlots} slots blocked`
          }
          sparkColor="#0d9488"
        />
      </div>

      <button
        type="button"
        onClick={() => setMoreMetricsOpen((o) => !o)}
        className="flex items-center gap-1 text-xs font-semibold text-navy-700 hover:text-navy-900"
      >
        <ChevronDown className={`w-4 h-4 transition-transform ${moreMetricsOpen ? 'rotate-180' : ''}`} />
        {moreMetricsOpen ? 'Hide' : 'Show'} more metrics
      </button>

      {moreMetricsOpen ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <StatCardCompact
            title="Active courts"
            value={`${stats.activeCourts.length}/${courts.length}`}
            subtitle="Current snapshot"
            onClick={() => navigate('/courts')}
          />
          <StatCardCompact
            title="Active users"
            value={apiDash?.totalCustomers ?? stats.activeMembers.length}
            subtitle="Members registered"
            onClick={() => navigate('/members')}
          />
          {apiDash?.todayCancelledBookings != null ? (
            <StatCardCompact
              title="Cancelled today"
              value={String(apiDash.todayCancelledBookings)}
              subtitle="Booking count"
              onClick={() => navigate('/reports/bookings')}
            />
          ) : null}
          {apiDash?.cancelledBookingValueMtd != null ? (
            <StatCardCompact
              title="Cancelled value MTD"
              value={formatCurrency(apiDash.cancelledBookingValueMtd, 'BHD', 3)}
              subtitle="Not counted as revenue"
              onClick={() => navigate('/reports/revenue')}
            />
          ) : null}
          {apiDash?.refundedRevenueMtd != null ? (
            <StatCardCompact
              title="Refunded MTD"
              value={formatCurrency(apiDash.refundedRevenueMtd, 'BHD', 3)}
              subtitle="Removed from recognized revenue"
              onClick={() => navigate('/reports/payments')}
            />
          ) : null}
          {apiDash?.monthlyRevenue != null ? (
            <StatCardCompact
              title="Monthly revenue"
              value={formatCurrency(apiDash.monthlyRevenue, 'BHD', 3)}
              subtitle="Recognized · month to date"
              onClick={() => navigate('/reports/revenue')}
            />
          ) : null}
          {apiDash?.peakHourLabel ? (
            <StatCardCompact
              title="Peak hour"
              value={apiDash.peakHourLabel}
              subtitle={apiDash.topCourt?.name ? `Top: ${apiDash.topCourt.name}` : undefined}
              onClick={() => navigate('/reports/bookings')}
            />
          ) : null}
          {datePreset === 'today' && (apiDash as { availableSlotsToday?: number })?.availableSlotsToday != null ? (
            <StatCardCompact
              title="Available slots"
              value={String((apiDash as { availableSlotsToday?: number }).availableSlotsToday)}
              subtitle="Today"
              onClick={() => navigate('/schedule')}
            />
          ) : null}
          {datePreset !== 'today' ? (
            <StatCardCompact
              title="Blocked slots"
              value={`${stats.blockedSlotPercent}%`}
              subtitle={`${stats.blockedSlots}/${stats.totalSlots}`}
              onClick={() => navigate('/schedule')}
            />
          ) : null}
        </div>
      ) : null}

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Booking Trend */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-slate-100 shadow-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-navy-900">Revenue Trend</h3>
              <p className="text-xs text-slate-400 mt-0.5">Recognized revenue · {rangeSummary}</p>
            </div>
            <TrendingUp className="w-4 h-4 text-slate-400" />
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={revenueChartData}>
              <defs>
                <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#102a43" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#102a43" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={v => `BD${v}`} />
              <Tooltip
                formatter={(value) => [formatCurrency(typeof value === 'number' ? value : Number(value), 'BHD', 3), 'Confirmed revenue']}
                contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}
              />
              <Area type="monotone" dataKey="revenue" stroke="#102a43" strokeWidth={2} fill="url(#revenueGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Court Utilization */}
        <div className="bg-white rounded-xl border border-slate-100 shadow-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-navy-900">Court Utilization</h3>
              <p className="text-xs text-slate-400 mt-0.5">Confirmed/completed share · {rangeSummary}</p>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={courtUtilizationChartData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
              <YAxis dataKey="courtName" type="category" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} width={70} />
              <Tooltip
                formatter={(value) => {
                  const n = typeof value === 'number' ? value : Number(value);
                  return [`${Number.isFinite(n) ? n : 0}%`, 'Utilization'];
                }}
                contentStyle={{ fontSize: 12, borderRadius: 8 }}
              />
              <Bar dataKey="utilization" radius={[0, 4, 4, 0]}>
                {courtUtilizationChartData.map((entry, i) => (
                  <Cell key={i} fill={entry.utilization > 70 ? '#102a43' : entry.utilization > 40 ? '#627d98' : '#bcccdc'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Recent Bookings */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-slate-100 shadow-card">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 gap-4">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-navy-900">Recent Bookings</h3>
              <p className="text-xs text-slate-400 mt-0.5 truncate">{rangeSummary}</p>
            </div>
            <button onClick={() => navigate('/bookings')} className="text-xs text-navy-700 hover:text-navy-900 font-medium flex items-center gap-1 transition-colors">
              View all <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-50">
                  {['Member', 'Court', 'Date', 'Amount', 'Status'].map(h => (
                    <th key={h} className="text-left py-3 px-4 text-xs font-semibold text-slate-400 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recentBookings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-sm text-slate-500">
                      No bookings in this period.
                    </td>
                  </tr>
                ) : (
                recentBookings.map(b => (
                  <tr key={b.bookingId} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                    <td className="py-2 px-4 font-medium text-slate-700">{b.memberName}</td>
                    <td className="py-2 px-4 text-slate-500">{b.courtName}</td>
                    <td className="py-2 px-4 text-slate-500">{formatDate(b.date)}</td>
                    <td className="py-2 px-4 text-slate-700 font-medium">{formatCurrency(b.totalAmount, 'BHD', 3)}</td>
                    <td className="py-2 px-4">{recentBookingStatusCell(b)}</td>
                  </tr>
                ))
                )}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3 p-4">
            {recentBookings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-sm text-slate-500">
                No bookings in this period.
              </div>
            ) : (
              recentBookings.map(b => (
                <div key={b.bookingId} className="rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
                  <p className="text-sm font-semibold text-navy-900">{b.memberName}</p>
                  <dl className="mt-3 space-y-2.5">
                    <div className="grid grid-cols-[minmax(0,34%)_1fr] gap-x-3 gap-y-1 items-start">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Court</dt>
                      <dd className="min-w-0 text-sm text-slate-600 break-words">{b.courtName}</dd>
                    </div>
                    <div className="grid grid-cols-[minmax(0,34%)_1fr] gap-x-3 gap-y-1 items-start">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Date</dt>
                      <dd className="min-w-0 text-sm text-slate-600">{formatDate(b.date)}</dd>
                    </div>
                    <div className="grid grid-cols-[minmax(0,34%)_1fr] gap-x-3 gap-y-1 items-start">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Amount</dt>
                      <dd className="min-w-0 text-sm font-medium text-slate-700">{formatCurrency(b.totalAmount, 'BHD', 3)}</dd>
                    </div>
                    <div className="grid grid-cols-[minmax(0,34%)_1fr] gap-x-3 gap-y-1 items-start">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Status</dt>
                      <dd className="min-w-0">{recentBookingStatusCell(b)}</dd>
                    </div>
                  </dl>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Alerts + Upcoming (tabbed) */}
        <div className="bg-white rounded-xl border border-slate-100 shadow-card p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5">
              {(['alerts', 'upcoming'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSideTab(t)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md capitalize ${
                    sideTab === t ? 'bg-navy-800 text-white' : 'text-slate-500'
                  }`}
                >
                  {t === 'alerts' ? `Alerts${alerts.length ? ` (${alerts.length})` : ''}` : 'Upcoming'}
                </button>
              ))}
            </div>
            {sideTab === 'upcoming' ? (
              <button onClick={() => navigate('/schedule')} className="text-xs text-navy-700 hover:text-navy-900 font-medium flex items-center gap-1">
                Calendar <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>
          {sideTab === 'alerts' ? (
            alerts.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No alerts right now.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {alerts.map((a, i) => (
                  <div key={i} className={`flex items-start gap-2.5 p-2.5 rounded-lg text-xs ${a.type === 'error' ? 'bg-red-50 text-red-700' : a.type === 'warning' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}>
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                    <span>{a.msg}</span>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {upcomingBookings.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No upcoming bookings.</p>
              ) : (
                upcomingBookings.map(b => (
                  <div key={b.bookingId} className="flex items-center gap-3">
                    <div className="w-1 h-7 bg-navy-800 rounded-full flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-700 truncate">{b.memberName}</p>
                      <p className="text-xs text-slate-400">{b.courtName} · {b.startTime}–{b.endTime}</p>
                    </div>
                    <span className="text-xs text-slate-400 flex-shrink-0">{formatDate(b.date)}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
