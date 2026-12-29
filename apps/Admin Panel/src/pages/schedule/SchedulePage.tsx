import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, List, CalendarDays, Clock, X, Users, MapPin, Banknote, SlidersHorizontal, Ban, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../context/AppDataContext';
import { useBookingsQuery } from '../../query/useBookingsQuery';
import { Button } from '../../components/ui/Button';
import { BookingStatusBadge } from '../../components/ui/Badge';
import { Drawer } from '../../components/ui/Drawer';
import { BookingAddonDetails } from '../../components/bookings/BookingAddonDetails';
import { Modal, ConfirmDialog } from '../../components/ui/Modal';
import { formatDate, formatCurrency, formatDuration } from '../../utils/formatters';
import type { Booking, BookingStatus, CourtSlot } from '../../types';
import { adminApi } from '../../api/client';

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const BLOCKED_BY_ADMIN_FILTER = 'Blocked by Admin';

const STATUS_STYLES: Record<BookingStatus, { dot: string; pill: string; text: string }> = {
  Confirmed: { dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200', text: 'text-emerald-700' },
  Cancelled: { dot: 'bg-red-400', pill: 'bg-red-50 text-red-500 border-red-200', text: 'text-red-500' },
  Completed: { dot: 'bg-slate-400', pill: 'bg-slate-100 text-slate-500 border-slate-200', text: 'text-slate-500' },
};

function to12h(t: string) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const period = h < 12 ? 'AM' : 'PM';
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

function dropBlockedEntry(prev: Record<string, { reason: string }>, key: string) {
  if (!prev[key]) return prev;
  const next = { ...prev };
  delete next[key];
  return next;
}

/** UTC weekday (0–6), aligned with API slot templates. */
function utcDayOfWeekFromDateStr(dateStr: string): number {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

type ScheduleBlockRow = {
  id?: string;
  courtId: string;
  slotTemplateId?: string | null;
  reason?: string;
};

function minutesFromTime(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

type SidebarCourtPillBarProps = {
  value: string;
  onChange: (courtId: string) => void;
  courts: { courtId: string; name: string }[];
  bookingCount: (courtId: string) => number;
  blockedCount: (courtId: string) => number;
};

function SidebarCourtPillBar({
  value,
  onChange,
  courts,
  bookingCount,
  blockedCount,
}: SidebarCourtPillBarProps) {
  const totalBookings = courts.reduce((sum, c) => sum + bookingCount(c.courtId), 0);
  const totalBlocked = courts.reduce((sum, c) => sum + blockedCount(c.courtId), 0);

  return (
    <div
      className="flex flex-wrap gap-1 rounded-xl border border-slate-100 bg-slate-50/90 p-1"
      role="tablist"
      aria-label="Filter sidebar by court"
    >
      <button
        type="button"
        role="tab"
        aria-selected={!value}
        onClick={() => onChange('')}
        className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-all ${
          !value ? 'bg-navy-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white hover:text-navy-800'
        }`}
      >
        All
        <span className={`ml-1 tabular-nums ${!value ? 'text-white/80' : 'text-slate-400'}`}>
          {totalBookings + totalBlocked}
        </span>
      </button>
      {courts.map((court) => {
        const active = value === court.courtId;
        const count = bookingCount(court.courtId) + blockedCount(court.courtId);
        if (count === 0 && !active) return null;
        return (
          <button
            key={court.courtId}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(court.courtId)}
            title={court.name}
            className={`max-w-full truncate rounded-full px-3 py-1.5 text-[11px] font-semibold transition-all ${
              active ? 'bg-navy-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white hover:text-navy-800'
            }`}
          >
            <span className="truncate">{court.name}</span>
            <span className={`ml-1 tabular-nums ${active ? 'text-white/80' : 'text-slate-400'}`}>
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function slotHasActiveBooking(slot: CourtSlot, dateStr: string, dayBookings: Booking[]): boolean {
  const slotStart = minutesFromTime(slot.startTime);
  const slotEnd = minutesFromTime(slot.endTime);
  return dayBookings.some((b) => {
    if (b.date !== dateStr || b.courtId !== slot.courtId) return false;
    if (b.status !== 'Confirmed' && b.status !== 'Completed') return false;
    const bookingStart = minutesFromTime(b.startTime);
    const bookingEnd = minutesFromTime(b.endTime);
    return bookingStart < slotEnd && bookingEnd > slotStart;
  });
}

export const SchedulePage: React.FC = () => {
  const { t } = useTranslation(['schedule', 'common', 'nav']);

  const { bookings, courts, courtSlots, ensureCourtSlotsLoaded, applyBookingsFromServer } = useAppData();
  const bookingsQuery = useBookingsQuery(true);

  useEffect(() => {
    if (bookingsQuery.data) applyBookingsFromServer(bookingsQuery.data);
  }, [bookingsQuery.data, applyBookingsFromServer]);

  useEffect(() => {
    void ensureCourtSlotsLoaded();
  }, [ensureCourtSlotsLoaded]);
  const navigate = useNavigate();

  const today = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => {
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }, [today]);

  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [filterCourt, setFilterCourt] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [sidebarCourtFilter, setSidebarCourtFilter] = useState('');
  const [drawerBooking, setDrawerBooking] = useState<Booking | null>(null);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [blockCourtId, setBlockCourtId] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [courtSearch, setCourtSearch] = useState('');
  const [courtDropOpen, setCourtDropOpen] = useState(false);
  const [sidebarUnblockSlotId, setSidebarUnblockSlotId] = useState<string | null>(null);
  const [blockedSlots, setBlockedSlots] = useState<Record<string, { reason: string }>>({});
  const [blockActionError, setBlockActionError] = useState('');

  useEffect(() => {
    if (selectedDate < todayStr) setShowBlockModal(false);
  }, [selectedDate, todayStr]);

  const selectedDayOfWeek = useMemo(
    () => utcDayOfWeekFromDateStr(selectedDate),
    [selectedDate]
  );

  const loadBlockedSlots = useCallback(async () => {
    try {
      const rows = await adminApi.getScheduleBlocks(selectedDate);
      if (!Array.isArray(rows)) return;
      const dow = utcDayOfWeekFromDateStr(selectedDate);
      const next: Record<string, { reason: string }> = {};
      rows.forEach((raw) => {
        const block = raw as ScheduleBlockRow;
        const reason = block.reason || 'Blocked by admin';
        if (block.slotTemplateId) {
          const slot = courtSlots.find(
            (s) => s.slotTemplateId === block.slotTemplateId && s.dayOfWeek === dow
          );
          if (slot) {
            next[`${selectedDate}::${slot.slotId}`] = { reason };
          }
          return;
        }
        courtSlots
          .filter((s) => s.courtId === block.courtId && s.dayOfWeek === dow && s.isActive)
          .forEach((slot) => {
            next[`${selectedDate}::${slot.slotId}`] = { reason };
          });
      });
      setBlockedSlots(next);
    } catch {
      /* keep existing blocks on poll failure */
    }
  }, [selectedDate, courtSlots]);

  useEffect(() => {
    void loadBlockedSlots();
    const intervalId = window.setInterval(() => {
      void loadBlockedSlots();
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, [loadBlockedSlots]);

  const makeBlockKey = (date: string, slotId: string) => `${date}::${slotId}`;
  const blockKey = (slotId: string) => makeBlockKey(selectedDate, slotId);
  const isSlotBlocked = (slotId: string) => !!blockedSlots[blockKey(slotId)];
  const unblockSlotForSelectedDate = async (slotId: string) => {
    const key = blockKey(slotId);
    const slot = courtSlots.find(s => s.slotId === slotId);
    if (slot) {
      try {
        const rows = await adminApi.getScheduleBlocks(selectedDate) as unknown[];
        const hit = Array.isArray(rows)
          ? (rows as ScheduleBlockRow[]).find((b) => {
            if (b.courtId !== slot.courtId) return false;
            if (slot.slotTemplateId) return b.slotTemplateId === slot.slotTemplateId;
            return !b.slotTemplateId;
          })
          : null;
        if (hit?.id) await adminApi.releaseScheduleBlock(hit.id);
      } catch {
        return;
      }
    }
    setBlockedSlots(prev => dropBlockedEntry(prev, key));
  };

  const toggleBlock = async (slotId: string) => {
    const key = blockKey(slotId);
    const slot = courtSlots.find(s => s.slotId === slotId);
    if (!slot) return;
    setBlockActionError('');
    if (blockedSlots[key]) {
      await unblockSlotForSelectedDate(slotId);
      setBlockReason('');
      return;
    }
    if (slotHasActiveBooking(slot, selectedDate, bookings)) {
      setBlockActionError('This slot has a booking and cannot be blocked. Cancel or reschedule the booking first.');
      return;
    }
    try {
      await adminApi.createScheduleBlock({
        courtId: slot.courtId,
        blockDate: selectedDate,
        reason: blockReason || 'Blocked by admin',
        ...(slot.slotTemplateId ? { slotTemplateId: slot.slotTemplateId } : {})
      });
    } catch (err: unknown) {
      const message = err instanceof Error
        ? err.message
        : 'Could not block this slot.';
      setBlockActionError(message);
      return;
    }
    setBlockedSlots(prev => ({ ...prev, [key]: { reason: blockReason || 'Blocked by admin' } }));
    setBlockReason('');
  };

  const STATUSES: BookingStatus[] = ['Confirmed', 'Cancelled', 'Completed'];

  const prevMonth = () => {
    if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(y => y - 1); }
    else setCurrentMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(y => y + 1); }
    else setCurrentMonth(m => m + 1);
  };

  const calendarDays = useMemo(() => {
    const firstDay = new Date(currentYear, currentMonth, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const days: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let i = 1; i <= daysInMonth; i++) days.push(i);
    return days;
  }, [currentMonth, currentYear]);

  const dateStr = (day: number) => {
    const m = String(currentMonth + 1).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${currentYear}-${m}-${d}`;
  };

  const filteredBookings = (ds: string) =>
    bookings.filter(b => {
      if (b.date !== ds) return false;
      if (filterCourt && b.courtId !== filterCourt) return false;
      if (filterStatus === BLOCKED_BY_ADMIN_FILTER) return false;
      if (filterStatus && b.status !== filterStatus) return false;
      return true;
    });

  const selectedDateBookings = filteredBookings(selectedDate);
  const isSelectedDatePast = selectedDate < todayStr;

  const sidebarCourts = useMemo(
    () => [...courts]
      .filter((c) => c.status === 'Active')
      .sort((a, b) => a.name.localeCompare(b.name)),
    [courts]
  );

  const allDateBlockedSlots = useMemo(
    () => courtSlots
      .filter((s) => s.dayOfWeek === selectedDayOfWeek && isSlotBlocked(s.slotId))
      .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.courtId.localeCompare(b.courtId)),
    [courtSlots, selectedDayOfWeek, blockedSlots, selectedDate]
  );

  const sidebarBookings = useMemo(
    () => (sidebarCourtFilter
      ? selectedDateBookings.filter((b) => b.courtId === sidebarCourtFilter)
      : selectedDateBookings),
    [selectedDateBookings, sidebarCourtFilter]
  );

  const sidebarBlockedSlots = useMemo(
    () => (sidebarCourtFilter
      ? allDateBlockedSlots.filter((s) => s.courtId === sidebarCourtFilter)
      : allDateBlockedSlots),
    [allDateBlockedSlots, sidebarCourtFilter]
  );

  const sidebarBookingCount = (courtId: string) =>
    selectedDateBookings.filter((b) => b.courtId === courtId).length;

  const sidebarBlockedCount = (courtId: string) =>
    allDateBlockedSlots.filter((s) => s.courtId === courtId).length;

  useEffect(() => {
    if (!sidebarCourtFilter) return;
    const hasBookings = selectedDateBookings.some((b) => b.courtId === sidebarCourtFilter);
    const hasBlocked = allDateBlockedSlots.some((s) => s.courtId === sidebarCourtFilter);
    if (!hasBookings && !hasBlocked) setSidebarCourtFilter('');
  }, [selectedDate, sidebarCourtFilter, selectedDateBookings, allDateBlockedSlots]);

  const sidebarUnblockMessage = useMemo(() => {
    if (!sidebarUnblockSlotId) return '';
    const s = courtSlots.find(x => x.slotId === sidebarUnblockSlotId);
    const key = `${selectedDate}::${sidebarUnblockSlotId}`;
    const reason = blockedSlots[key]?.reason;
    if (!s) {
      return `${reason ? `(${reason}) ` : ''}Remove this block for ${formatDate(selectedDate)} and make the slot bookable again?`;
    }
    const court = courts.find(c => c.courtId === s.courtId);
    const time = `${to12h(s.startTime)} – ${to12h(s.endTime)}`;
    const head = [formatDate(selectedDate), time, court?.name].filter(Boolean).join(' · ');
    return `Make ${head} available for booking again?${reason ? ` This block was: ${reason}.` : ''}`;
  }, [sidebarUnblockSlotId, courtSlots, courts, selectedDate, blockedSlots]);

  const monthBookings = bookings.filter(b => {
    const d = new Date(b.date);
    return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  });

  return (
    <div className="space-y-5">

      {/* ── Hero Header ── */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
        <div className="h-[3px]" style={{ background: 'linear-gradient(90deg, #b07d26 0%, #fdc425 50%, transparent 100%)' }} />
        <div className="px-4 py-5 sm:px-7 sm:py-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-0">

          {/* Left: icon + title */}
          <div className="flex items-start gap-3 sm:items-center sm:gap-5 flex-1 min-w-0">
            <div className="relative flex-shrink-0">
              <div className="absolute inset-0 rounded-2xl blur-md opacity-30" style={{ backgroundColor: '#fdc425' }} />
              <div className="relative w-11 h-11 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center border border-yellow-200/60"
                style={{ background: 'linear-gradient(135deg, rgba(253,196,37,0.18) 0%, rgba(176,125,38,0.12) 100%)' }}>
                <CalendarDays className="w-5 h-5 sm:w-7 sm:h-7" style={{ color: '#b07d26' }} />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] sm:tracking-[0.2em] mb-1.5 sm:mb-2" style={{ color: '#b07d26' }}>
                Booking Schedule
              </p>
              <h1 className="font-display text-xl sm:text-[24px] font-bold text-navy-900 leading-tight sm:leading-none tracking-tight">
                Schedule Calendar
              </h1>
              <div className="flex flex-col gap-1.5 mt-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2 sm:mt-2.5">
                <span className="text-[11px] text-slate-400">{MONTHS[currentMonth]} {currentYear}</span>
                <span className="hidden sm:inline text-slate-200">·</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-navy-50 text-navy-700 border border-navy-100">
                    {monthBookings.length} bookings this month
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                    {monthBookings.filter(b => b.status === 'Confirmed').length} confirmed
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="w-px self-stretch bg-slate-100 flex-shrink-0 mx-6 hidden lg:block" />

          {/* Right: actions */}
          <div className="flex-shrink-0 hidden lg:flex items-center gap-2">
            {!isSelectedDatePast && (
              <button
                onClick={() => { setBlockCourtId(''); setBlockReason(''); setCourtSearch(''); setCourtDropOpen(false); setShowBlockModal(true); }}
                className="flex items-center gap-1.5 h-8 px-3 rounded-lg border border-red-200 bg-red-50 text-red-500 text-xs font-semibold hover:bg-red-100 transition-colors"
              >
                <Ban className="w-3.5 h-3.5" />
                Block a Slot
              </button>
            )}
            <Button variant="gold" size="sm" icon={<List className="w-4 h-4" />} onClick={() => navigate('/bookings')}>
              View Booking
            </Button>
          </div>

          {/* Mobile */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:hidden">
            {!isSelectedDatePast && (
              <button
                onClick={() => { setBlockCourtId(''); setBlockReason(''); setCourtSearch(''); setCourtDropOpen(false); setShowBlockModal(true); }}
                className="flex items-center gap-1.5 h-8 px-3 rounded-lg border border-red-200 bg-red-50 text-red-500 text-xs font-semibold hover:bg-red-100 transition-colors"
              >
                <Ban className="w-3.5 h-3.5" />
                Block
              </button>
            )}
            <Button variant="gold" size="sm" icon={<List className="w-4 h-4" />} onClick={() => navigate('/bookings')}>
              View Booking
            </Button>
          </div>
        </div>
      </div>

      {/* ── Filter bar (always visible) ── */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-card px-5 py-3.5 flex flex-wrap items-center gap-3">
        <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
        <select
          value={filterCourt}
          onChange={e => setFilterCourt(e.target.value)}
          className="h-8 px-3 border border-slate-200 bg-white text-xs text-slate-700 rounded-lg focus:outline-none focus:border-gold-500 hover:border-slate-300 transition-colors"
        >
          <option value="">All Courts</option>
          {courts.map(c => <option key={c.courtId} value={c.courtId}>{c.name}</option>)}
        </select>
        <select
          value={filterStatus}
          onChange={e => setFilterStatus(e.target.value)}
          className="h-8 px-3 border border-slate-200 bg-white text-xs text-slate-700 rounded-lg focus:outline-none focus:border-gold-500 hover:border-slate-300 transition-colors"
        >
          <option value="">All Statuses</option>
          {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          <option value={BLOCKED_BY_ADMIN_FILTER}>{BLOCKED_BY_ADMIN_FILTER}</option>
        </select>
        {(filterCourt || filterStatus) && (
          <button onClick={() => { setFilterCourt(''); setFilterStatus(''); }} className="text-xs text-slate-400 hover:text-red-500 transition-colors font-medium">
            Clear all
          </button>
        )}
        {/* Legend */}
        <div className="flex items-center gap-3 ml-auto flex-wrap">
          {STATUSES.map(s => (
            <div key={s} className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${STATUS_STYLES[s].dot}`} />
              <span className="text-[11px] text-slate-500">{s}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col xl:flex-row gap-5">

        {/* ── Calendar ── */}
        <div className="flex-1 bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
          {/* Month nav */}
          <div className="flex items-center justify-between px-3 py-3 md:px-6 md:py-4 border-b border-slate-100">
            <button onClick={prevMonth} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 transition-colors text-slate-500">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <h2 className="font-display text-[15px] font-bold text-navy-900 tracking-tight">{MONTHS[currentMonth]} {currentYear}</h2>
              <button
                onClick={() => { setCurrentMonth(today.getMonth()); setCurrentYear(today.getFullYear()); setSelectedDate(todayStr); }}
                className="text-[11px] px-2.5 py-1 bg-gold-50 text-gold-700 border border-gold-200 rounded-lg hover:bg-gold-100 transition-colors font-semibold"
                style={{ color: '#b07d26', backgroundColor: 'rgba(176,125,38,0.08)', borderColor: 'rgba(176,125,38,0.2)' }}
              >
                Today
              </button>
            </div>
            <button onClick={nextMonth} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 transition-colors text-slate-500">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Day labels */}
          <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/60">
            {DAYS_OF_WEEK.map(d => (
              <div key={d} className="py-2 md:py-2.5 text-center text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-wide md:tracking-widest">
                <span className="md:hidden">{d.slice(0, 1)}</span>
                <span className="hidden md:inline">{d}</span>
              </div>
            ))}
          </div>

          {/* Days */}
          <div className="grid grid-cols-7">
            {calendarDays.map((day, i) => {
              if (!day) return <div key={`empty-${i}`} className="border-b border-r border-slate-50 min-h-[68px] md:min-h-[96px] bg-slate-50/30" />;
              const ds = dateStr(day);
              const dayBookings = filteredBookings(ds);
              const cellDow = utcDayOfWeekFromDateStr(ds);
              const dayBlockedSlots = courtSlots
                .filter(s => s.dayOfWeek === cellDow && !!blockedSlots[makeBlockKey(ds, s.slotId)])
                .sort((a, b) => a.startTime.localeCompare(b.startTime));
              const isToday = ds === todayStr;
              const isSelected = ds === selectedDate;
              const isPast = ds < todayStr;
              const isFriSat = (new Date(ds).getDay() === 5 || new Date(ds).getDay() === 6);

              return (
                <div
                  key={ds}
                  onClick={() => setSelectedDate(ds)}
                  className={`border-b border-r min-h-[68px] md:min-h-[96px] p-1 md:p-2 cursor-pointer transition-all duration-100
                    ${isToday ? 'bg-white' : isSelected ? 'bg-sky-50' : isFriSat ? 'bg-slate-50/60' : 'hover:bg-slate-50'} border-slate-100
                    ${isToday ? 'ring-2 ring-inset ring-blue-600' : isSelected ? 'ring-2 ring-inset ring-blue-500' : ''}
                    ${i % 7 === 6 ? 'border-r-0' : ''}`}
                >
                  {/* Day number */}
                  <div className="flex items-center justify-between mb-1 md:mb-1.5">
                    <span className={`text-[11px] md:text-xs font-bold w-5 h-5 md:w-6 md:h-6 rounded-full flex items-center justify-center
                      ${isToday ? 'bg-blue-600 text-white' : isSelected ? 'text-blue-600 font-extrabold' : isPast ? 'text-slate-300' : 'text-slate-600'}`}
                      style={{}}
                    >
                      {day}
                    </span>
                    {dayBookings.length > 0 && !isSelected && (
                      <span className="text-[8px] md:text-[9px] font-bold text-slate-400 bg-slate-100 px-1 py-0.5 rounded-full leading-none">
                        {dayBookings.length}
                      </span>
                    )}
                  </div>

                  {/* Mobile: compact status dots (tap day for full list in sidebar) */}
                  <div className="md:hidden">
                    {(dayBookings.length > 0 || dayBlockedSlots.length > 0) && (
                      <div className="flex flex-wrap gap-0.5 px-0.5">
                        {dayBookings.slice(0, 4).map(b => (
                          <span
                            key={b.bookingId}
                            title={`${b.memberName} · ${to12h(b.startTime)} – ${to12h(b.endTime)}`}
                            className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLES[b.status].dot}`}
                          />
                        ))}
                        {dayBlockedSlots.slice(0, 2).map(slot => (
                          <span
                            key={`blocked-dot-${slot.slotId}`}
                            title={blockedSlots[makeBlockKey(ds, slot.slotId)]?.reason || 'Blocked'}
                            className="inline-flex h-1.5 w-1.5 items-center justify-center rounded-full bg-red-400"
                          />
                        ))}
                      </div>
                    )}
                    {dayBookings.length > 4 && (
                      <p className={`mt-0.5 text-[8px] font-semibold leading-none px-0.5 ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>
                        +{dayBookings.length - 4}
                      </p>
                    )}
                  </div>

                  {/* Desktop: booking pills */}
                  <div className="hidden md:block space-y-0.5">
                    {dayBookings.slice(0, 2).map(b => (
                      <div
                        key={b.bookingId}
                        onClick={e => { e.stopPropagation(); setSelectedDate(ds); setDrawerBooking(b); }}
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-medium cursor-pointer hover:opacity-80 border ${STATUS_STYLES[b.status].pill}`}
                      >
                        <div className="flex items-center gap-1 min-w-0">
                          <span className={`w-1 h-1 rounded-full flex-shrink-0 ${STATUS_STYLES[b.status].dot}`} />
                          <span className="truncate">{b.memberName.split(' ')[0]}</span>
                        </div>
                        <div className="pl-2 mt-0.5">
                          <span className="tabular-nums text-[9px] leading-none">{to12h(b.startTime)} – {to12h(b.endTime)}</span>
                        </div>
                      </div>
                    ))}
                    {dayBookings.length > 2 && (
                      <p className={`text-[10px] font-semibold px-1 ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>
                        +{dayBookings.length - 2} more
                      </p>
                    )}
                    {dayBlockedSlots.slice(0, 1).map(slot => (
                      <div
                        key={`blocked-${slot.slotId}`}
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium truncate border bg-red-50 text-red-600 border-red-200"
                        title={blockedSlots[makeBlockKey(ds, slot.slotId)]?.reason || 'Blocked by admin'}
                      >
                        <Ban className="w-2.5 h-2.5 flex-shrink-0" />
                        <span className="tabular-nums flex-shrink-0 whitespace-nowrap">{to12h(slot.startTime)}</span>
                        <span className="truncate">Blocked</span>
                      </div>
                    ))}
                    {dayBlockedSlots.length > 1 && (
                      <p className={`text-[10px] font-semibold px-1 ${isSelected ? 'text-red-300' : 'text-red-400'}`}>
                        +{dayBlockedSlots.length - 1} blocked
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Side Panel ── */}
        <div className="xl:w-80 space-y-4">
          {/* Selected date header */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
            <div className="h-[3px]" style={{ background: 'linear-gradient(90deg, #b07d26 0%, #fdc425 60%, transparent 100%)' }} />
            <div className="px-5 py-4">
              <div className="flex items-center justify-between mb-1">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em]" style={{ color: '#b07d26' }}>
                  Selected Date
                </p>
                {selectedDate === todayStr && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(176,125,38,0.1)', color: '#b07d26' }}>
                    TODAY
                  </span>
                )}
              </div>
              <h3 className="font-display text-lg font-bold text-navy-900 leading-tight">{formatDate(selectedDate)}</h3>
              <p className="text-xs text-slate-400 mt-1">
                {selectedDateBookings.length} booking{selectedDateBookings.length !== 1 ? 's' : ''} scheduled
                {allDateBlockedSlots.length > 0 && (
                  <> · {allDateBlockedSlots.length} blocked</>
                )}
              </p>
            </div>
          </div>

          {(selectedDateBookings.length > 0 || allDateBlockedSlots.length > 0) && (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-3">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400 mb-2">
                Filter by court
              </p>
              <SidebarCourtPillBar
                value={sidebarCourtFilter}
                onChange={setSidebarCourtFilter}
                courts={sidebarCourts}
                bookingCount={sidebarBookingCount}
                blockedCount={sidebarBlockedCount}
              />
            </div>
          )}

          {/* Bookings list */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400 mb-3">
              Bookings
              {sidebarBookings.length > 0 && (
                <span className="ml-1.5 text-slate-500">({sidebarBookings.length})</span>
              )}
            </p>
            {selectedDateBookings.length === 0 ? (
              <div className="flex flex-col items-center py-6 text-center">
                <CalendarDays className="w-8 h-8 text-slate-200 mb-2" />
                <p className="text-xs text-slate-400 font-medium">No bookings for this date</p>
                <button onClick={() => navigate('/bookings')} className="mt-3 text-xs font-semibold" style={{ color: '#b07d26' }}>
                  + Add booking
                </button>
              </div>
            ) : sidebarBookings.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">
                No bookings for {sidebarCourts.find((c) => c.courtId === sidebarCourtFilter)?.name ?? 'this court'}.
              </p>
            ) : (
              <div className="space-y-2">
                {sidebarBookings.map(b => (
                  <button
                    key={b.bookingId}
                    onClick={() => setDrawerBooking(b)}
                    className="w-full text-left p-3 bg-slate-50 rounded-xl hover:bg-slate-100 transition-colors border border-slate-100 group"
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <span className="text-xs font-semibold text-navy-800 leading-tight">{b.memberName}</span>
                      <BookingStatusBadge status={b.status} />
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-slate-400 mb-1">
                      <Clock className="w-3 h-3 flex-shrink-0" />
                      {to12h(b.startTime)} – {to12h(b.endTime)}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <MapPin className="w-3 h-3 flex-shrink-0" />
                      {b.courtName}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Date-specific blocked slots */}
          {allDateBlockedSlots.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400 mb-1">
                  Blocked Slots
                  <span className="ml-1.5 text-slate-500">({sidebarBlockedSlots.length})</span>
                </p>
                <p className="text-[11px] text-slate-400 mb-3">Click a row to unblock</p>
                {sidebarBlockedSlots.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">
                    No blocked slots for {sidebarCourts.find((c) => c.courtId === sidebarCourtFilter)?.name ?? 'this court'}.
                  </p>
                ) : (
                <div className="space-y-1.5">
                  {sidebarBlockedSlots.map(s => {
                    const court = courts.find(c => c.courtId === s.courtId);
                    return (
                      <button
                        key={s.slotId}
                        type="button"
                        onClick={() => setSidebarUnblockSlotId(s.slotId)}
                        title="Unblock this slot"
                        className="w-full text-left rounded-xl border border-red-100 bg-red-50 p-2.5 transition-colors hover:border-red-200 hover:bg-red-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-red-600">{to12h(s.startTime)} – {to12h(s.endTime)}</p>
                          {court && (
                            <span className="text-[10px] font-semibold text-red-400 bg-red-100 px-1.5 py-0.5 rounded-full truncate max-w-[120px]">
                              {court.name}
                            </span>
                          )}
                        </div>
                        {blockedSlots[blockKey(s.slotId)]?.reason && (
                          <p className="text-[11px] text-red-400 mt-0.5">{blockedSlots[blockKey(s.slotId)].reason}</p>
                        )}
                      </button>
                    );
                  })}
                </div>
                )}
              </div>
          )}

        </div>

      </div>

      {/* ── Block a Slot Modal ── */}
      <Modal
        isOpen={showBlockModal}
        onClose={() => { setShowBlockModal(false); setBlockActionError(''); }}
        title="Block a Slot"
        subtitle={`Blocking slots for ${formatDate(selectedDate)}`}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setShowBlockModal(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => setShowBlockModal(false)}>Done</Button>
          </>
        }
      >
        <div className="space-y-5">

          {/* Date context banner */}
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-100">
            <div className="w-8 h-8 rounded-lg bg-red-100 flex items-center justify-center flex-shrink-0">
              <Ban className="w-4 h-4 text-red-500" />
            </div>
            <div>
              <p className="text-xs font-bold text-red-700">Blocking for {formatDate(selectedDate)}</p>
              <p className="text-[11px] text-red-400 mt-0.5">Blocked slots won't be available for booking on this date.</p>
            </div>
          </div>

          {/* Court selector — searchable dropdown */}
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400 mb-2">Select Court</p>
            <div className="relative">
              {/* Trigger / search input */}
              <div
                className={`flex items-center gap-2 h-10 px-3 rounded-xl border bg-white cursor-text transition-all ${courtDropOpen ? 'border-navy-400 ring-2 ring-navy-400/20' : 'border-slate-200 hover:border-slate-300'
                  }`}
                onClick={() => setCourtDropOpen(true)}
              >
                {blockCourtId && !courtDropOpen ? (
                  <>
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${courts.find(c => c.courtId === blockCourtId)?.status === 'Active' ? 'bg-emerald-400' : 'bg-slate-300'}`} />
                    <span className="text-sm font-medium text-navy-900 flex-1">{courts.find(c => c.courtId === blockCourtId)?.name}</span>
                    <button type="button" onClick={e => { e.stopPropagation(); setBlockCourtId(''); setCourtSearch(''); }} className="text-slate-300 hover:text-slate-500">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <input
                    autoFocus={courtDropOpen}
                    type="text"
                    value={courtSearch}
                    onChange={e => { setCourtSearch(e.target.value); setCourtDropOpen(true); }}
                    onFocus={() => setCourtDropOpen(true)}
                    placeholder="Search court…"
                    className="flex-1 text-sm text-slate-700 placeholder-slate-300 bg-transparent outline-none"
                  />
                )}
                <ChevronRight className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 transition-transform ${courtDropOpen ? 'rotate-90' : ''}`} />
              </div>

              {/* Dropdown list */}
              {courtDropOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => { setCourtDropOpen(false); setCourtSearch(''); }} />
                  <div className="absolute z-20 top-full mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
                    {courts
                      .filter(c => c.name.toLowerCase().includes(courtSearch.toLowerCase()))
                      .map(c => (
                        <button
                          key={c.courtId}
                          type="button"
                          onClick={() => { setBlockCourtId(c.courtId); setCourtDropOpen(false); setCourtSearch(''); }}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm text-left transition-colors hover:bg-slate-50 ${blockCourtId === c.courtId ? 'bg-navy-50 text-navy-800 font-semibold' : 'text-slate-700'
                            }`}
                        >
                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${c.status === 'Active' ? 'bg-emerald-400' : 'bg-slate-300'}`} />
                          <span className="flex-1">{c.name}</span>
                          <span className="text-[10px] text-slate-400 font-medium">{c.courtType}</span>
                          {blockCourtId === c.courtId && <CheckCircle className="w-3.5 h-3.5 text-navy-600 flex-shrink-0" />}
                        </button>
                      ))
                    }
                    {courts.filter(c => c.name.toLowerCase().includes(courtSearch.toLowerCase())).length === 0 && (
                      <p className="text-xs text-slate-400 text-center py-4">No courts match "{courtSearch}"</p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Reason */}
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400 mb-2">
              Block Reason <span className="normal-case font-normal text-slate-300">(optional)</span>
            </p>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {['Maintenance', 'Private Event', 'Cleaning', 'Staff Training', 'Emergency'].map(r => (
                <button key={r} type="button" onClick={() => setBlockReason(blockReason === r ? '' : r)}
                  className={`text-[11px] px-3 py-1 rounded-full border font-medium transition-all ${blockReason === r ? 'bg-red-500 text-white border-red-500' : 'bg-white text-slate-500 border-slate-200 hover:border-red-300 hover:text-red-500'
                    }`}>
                  {r}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={blockReason}
              onChange={e => setBlockReason(e.target.value)}
              placeholder="Or type a custom reason…"
              className="w-full h-9 px-3 border border-slate-200 bg-slate-50 text-sm text-slate-700 rounded-lg focus:outline-none focus:border-red-400 focus:bg-white placeholder-slate-300 transition-all"
            />
          </div>

          {/* Slot list */}
          {blockCourtId && (() => {
            const slots = courtSlots.filter(
              s => s.courtId === blockCourtId && s.dayOfWeek === selectedDayOfWeek && s.isActive
            );
            if (slots.length === 0) return (
              <p className="text-xs text-slate-400 text-center py-4 bg-slate-50 rounded-xl border border-slate-100">
                No active slots for this court.
              </p>
            );
            return (
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400 mb-2">
                  Time Slots · {slots.filter(s => isSlotBlocked(s.slotId)).length} blocked
                </p>
                <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                  {slots.map(slot => {
                    const blocked = isSlotBlocked(slot.slotId);
                    const hasBooking = slotHasActiveBooking(slot, selectedDate, bookings);
                    const canBlock = !blocked && !hasBooking;
                    return (
                      <div key={slot.slotId}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-xl border transition-all ${blocked ? 'bg-red-50 border-red-200' : hasBooking ? 'bg-amber-50/80 border-amber-200' : 'bg-slate-50 border-slate-100'
                          }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <Clock className={`w-3.5 h-3.5 flex-shrink-0 ${blocked ? 'text-red-400' : 'text-slate-400'}`} />
                          <div>
                            <p className={`text-xs font-semibold tabular-nums ${blocked ? 'text-red-600' : 'text-navy-800'}`}>
                              {to12h(slot.startTime)} – {to12h(slot.endTime)}
                            </p>
                            {blocked && blockedSlots[blockKey(slot.slotId)]?.reason && (
                              <p className="text-[10px] text-red-400 mt-0.5">{blockedSlots[blockKey(slot.slotId)].reason}</p>
                            )}
                            {!blocked && hasBooking && (
                              <p className="text-[10px] text-amber-700 mt-0.5">Booked — unblock via booking first</p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleBlock(slot.slotId)}
                          disabled={!blocked && hasBooking}
                          title={hasBooking && !blocked ? 'Slot has an active booking' : undefined}
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide transition-colors flex-shrink-0 ${blocked
                            ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border border-emerald-200'
                            : canBlock
                              ? 'bg-red-50 text-red-500 hover:bg-red-100 border border-red-200'
                              : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                            }`}
                        >
                          {blocked
                            ? <><CheckCircle className="w-3 h-3" /> Unblock</>
                            : <><Ban className="w-3 h-3" /> Block</>
                          }
                        </button>
                      </div>
                    );
                  })}
                </div>
                {blockActionError && (
                  <p className="mt-3 text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                    {blockActionError}
                  </p>
                )}
              </div>
            );
          })()}
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!sidebarUnblockSlotId}
        onClose={() => setSidebarUnblockSlotId(null)}
        onConfirm={() => {
          if (sidebarUnblockSlotId) unblockSlotForSelectedDate(sidebarUnblockSlotId);
          setSidebarUnblockSlotId(null);
        }}
        title="Unblock this slot?"
        message={sidebarUnblockMessage || 'Remove this block for the selected date?'}
        confirmLabel="Unblock"
      />

      {/* ── Booking Detail Drawer ── */}
      <Drawer
        isOpen={!!drawerBooking}
        onClose={() => setDrawerBooking(null)}
        title="Booking Details"
        subtitle={drawerBooking ? drawerBooking.bookingId : ''}
      >
        {drawerBooking && (
          <div className="space-y-5">
            {/* Status banner */}
            <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border ${STATUS_STYLES[drawerBooking.status].pill}`}>
              <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${STATUS_STYLES[drawerBooking.status].dot}`} />
              <div>
                <p className="text-xs font-bold uppercase tracking-wide">{drawerBooking.status}</p>
                <p className="text-[11px] mt-0.5 opacity-70">{drawerBooking.bookingId}</p>
              </div>
            </div>

            {/* Detail grid */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'User', value: drawerBooking.memberName, icon: <Users className="w-3.5 h-3.5" /> },
                { label: 'Court', value: drawerBooking.courtName, icon: <MapPin className="w-3.5 h-3.5" /> },
                { label: 'Date', value: formatDate(drawerBooking.date), icon: <CalendarDays className="w-3.5 h-3.5" /> },
                { label: 'Time', value: `${to12h(drawerBooking.startTime)} – ${to12h(drawerBooking.endTime)}`, icon: <Clock className="w-3.5 h-3.5" /> },
                { label: 'Duration', value: formatDuration(drawerBooking.duration), icon: <Clock className="w-3.5 h-3.5" /> },
                { label: 'Amount', value: formatCurrency(drawerBooking.totalAmount), icon: <Banknote className="w-3.5 h-3.5" /> },
                { label: 'Privacy curtains', value: drawerBooking.privacyCurtainsRequested ? 'Requested' : 'No', icon: <MapPin className="w-3.5 h-3.5" /> },
              ].map(s => (
                <div key={s.label} className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                  <div className="flex items-center gap-1.5 text-slate-400 mb-1.5">
                    {s.icon}
                    <p className="text-[10px] font-semibold uppercase tracking-wide">{s.label}</p>
                  </div>
                  <p className="text-sm font-bold text-navy-800">{s.value}</p>
                </div>
              ))}
            </div>

            <BookingAddonDetails lines={drawerBooking.addonLines ?? []} />

            {drawerBooking.notes && (
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400 mb-2">Notes</p>
                <p className="text-sm text-slate-600 bg-slate-50 rounded-xl px-4 py-3 border border-slate-100">{drawerBooking.notes}</p>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
};
