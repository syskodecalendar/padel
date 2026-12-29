import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Plus, Eye, Pencil as Edit, X, BookOpen, CheckCircle, Clock, XCircle,
  AlertCircle, Download,
  Search, Calendar, CalendarDays, ChevronDown, Minus, Package, CreditCard, Info, Check,
  ShoppingBag, MapPin,
} from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { useBookingsQuery } from '../../query/useBookingsQuery';
import { Button } from '../../components/ui/Button';
import { SearchAndFilterBar } from '../../components/ui/SearchAndFilterBar';
import { Badge, BookingStatusBadge, PaymentStatusBadge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { Drawer } from '../../components/ui/Drawer';
import { BookingAddonDetails } from '../../components/bookings/BookingAddonDetails';
import { Input } from '../../components/ui/Input';
import { formatCurrency, formatDate, formatDuration, formatTime12h } from '../../utils/formatters';
import type { Booking, BookingStatus, Court, CourtSlot, Equipment, PaymentStatus } from '../../types';
import { adminApi } from '../../api/client';

const PAYMENT_STATUSES: PaymentStatus[] = ['Pending', 'Confirmed', 'Cancelled', 'Failed', 'Refunded'];
type BookingTimeframe = 'upcoming' | 'today' | 'past';

const BOOKING_TIMEFRAME_PILLS: { value: BookingTimeframe; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'today', label: 'Today' },
  { value: 'past', label: 'Past' },
];

function todayDateKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function matchesBookingTimeframe(booking: Booking, timeframe: BookingTimeframe, now = new Date()): boolean {
  if (timeframe === 'today') return booking.date === todayDateKey(now);
  if (timeframe === 'past') return isBookingPast(booking, now);
  return !isBookingPast(booking, now);
}

function parseBookingEnd(booking: Booking): Date {
  const [y, mo, d] = booking.date.split('-').map(Number);
  const [h, mi] = booking.endTime.split(':').map(Number);
  return new Date(y, mo - 1, d, h, mi, 0, 0);
}

function isBookingPast(booking: Booking, now = new Date()): boolean {
  return parseBookingEnd(booking).getTime() < now.getTime();
}

const getEffectiveBookingStatus = (booking: Booking): BookingStatus | 'Failed' =>
  booking.paymentStatus === 'Failed' ? 'Failed' : booking.status;

function computeEndTime(startTime: string, durationMins: number): string {
  const [h, m] = startTime.split(':').map(Number);
  const total = h * 60 + m + durationMins;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function slotDurationMins(s: Pick<CourtSlot, 'startTime' | 'endTime'>): number {
  return timeToMinutes(s.endTime) - timeToMinutes(s.startTime);
}

function intervalsOverlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && a1 > b0;
}

function minorFieldToAmount(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n / 100 : null;
}

type QuoteAmountPayload = {
  totalAmount?: number;
  subtotalMinor?: string;
  discountMinor?: string;
  totalMinor?: string;
  appliedAdminDiscountPercent?: number | null;
};

function parseQuoteAmounts(quote: QuoteAmountPayload): {
  total: number | null;
  courtPrice: number | null;
  discount: number | null;
} {
  const totalFromMinor = minorFieldToAmount(quote.totalMinor);
  const total =
    typeof quote.totalAmount === 'number' && Number.isFinite(quote.totalAmount)
      ? quote.totalAmount
      : totalFromMinor;
  const courtFromMinor = minorFieldToAmount(quote.subtotalMinor);
  const discount = minorFieldToAmount(quote.discountMinor);
  return {
    total: total != null ? total : null,
    courtPrice: courtFromMinor,
    discount,
  };
}

type AddonFulfillment = 'RENT' | 'SALE';

function addonLineKey(equipmentId: string, type: AddonFulfillment) {
  return `${equipmentId}::${type}`;
}

function parseAddonLineKey(key: string): { equipmentId: string; fulfillmentType: AddonFulfillment } {
  const [equipmentId, type] = key.split('::');
  return { equipmentId, fulfillmentType: type === 'SALE' ? 'SALE' : 'RENT' };
}

function addonItemsFromQty(addOnQty: Record<string, number>) {
  return Object.entries(addOnQty)
    .filter(([, qty]) => qty > 0)
    .map(([key, quantity]) => {
      const parsed = parseAddonLineKey(key);
      return { equipmentId: parsed.equipmentId, quantity, fulfillmentType: parsed.fulfillmentType };
    })
    .filter((row) => row.equipmentId);
}

function addonLineAmount(
  equipmentId: string,
  qty: number,
  durationMins: number,
  equipmentList: Equipment[],
  fulfillmentType: AddonFulfillment = 'RENT'
): number {
  const eq = equipmentList.find(e => e.equipmentId === equipmentId);
  if (!eq) return 0;
  if (fulfillmentType === 'SALE') return (eq.salePackPrice ?? 0) * qty;
  return eq.sessionRate * qty;
}

function estimateCourtPrice(
  courtId: string,
  startTime: string,
  durationMins: number,
  courts: Court[],
  slots: CourtSlot[]
): number {
  const court = courts.find(c => c.courtId === courtId);
  if (!court) return 0;
  const bookingStart = timeToMinutes(startTime);
  const bookingEnd = bookingStart + durationMins;
  const matchingSlots = slots.filter(s =>
    s.courtId === courtId && s.isActive && !s.isBlocked &&
    intervalsOverlap(bookingStart, bookingEnd, timeToMinutes(s.startTime), timeToMinutes(s.endTime))
  );
  if (matchingSlots.length > 0) {
    let total = 0;
    for (const slot of matchingSlots) {
      const slotStart = timeToMinutes(slot.startTime);
      const slotEnd = timeToMinutes(slot.endTime);
      const overlapStart = Math.max(bookingStart, slotStart);
      const overlapEnd = Math.min(bookingEnd, slotEnd);
      const overlapMins = overlapEnd - overlapStart;
      const slotDur = slotEnd - slotStart;
      if (slotDur > 0 && overlapMins > 0) {
        total += slot.price * (overlapMins / slotDur);
      }
    }
    if (total > 0) return total;
  }
  return court.baseHourlyPrice * (durationMins / 60);
}

function pickDefaultSlotTimes(slots: CourtSlot[], courtId: string): { startTime: string; duration: number } {
  const list = slots
    .filter(s => s.courtId === courtId && s.isActive && !s.isBlocked)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  const first = list[0];
  if (!first) return { startTime: '10:00', duration: 60 };
  const rawDuration = slotDurationMins(first);
  const duration = Math.max(60, Math.min(180, rawDuration > 0 ? rawDuration : 60));
  return { startTime: first.startTime, duration };
}

interface BookingForm {
  memberId: string;
  memberName: string;
  courtId: string;
  courtName: string;
  date: string;
  startTime: string;
  duration: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  notes: string;
  /** Empty string = no discount; otherwise 10–100. */
  adminDiscountPercent: string;
}

const emptyForm = (): BookingForm => ({
  memberId: '', memberName: '', courtId: '', courtName: '',
  date: '', startTime: '', duration: 60,
  status: 'Confirmed', paymentStatus: 'Pending', notes: '',
  adminDiscountPercent: '',
});

const DISCOUNT_PERCENT_OPTIONS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;

export const BookingsPage: React.FC = () => {
  const { t } = useTranslation(['bookings', 'common', 'nav']);

  const { bookings, courts, members, equipment, courtSlots, refreshBookings, refreshMembers, ensureCourtSlotsLoaded, applyBookingsFromServer } = useAppData();
  const { showToast } = useToast();
  const bookingsQuery = useBookingsQuery(true);

  useEffect(() => {
    if (bookingsQuery.data) applyBookingsFromServer(bookingsQuery.data);
  }, [bookingsQuery.data, applyBookingsFromServer]);

  useEffect(() => {
    void ensureCourtSlotsLoaded();
  }, [ensureCourtSlotsLoaded]);

  const [search, setSearch] = useState('');
  const [filterCourt, setFilterCourt] = useState('');
  const [filterPayment, setFilterPayment] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterTimeframe, setFilterTimeframe] = useState<BookingTimeframe>('upcoming');
  const [modalOpen, setModalOpen] = useState(false);
  const [editBooking, setEditBooking] = useState<Booking | null>(null);
  const [form, setForm] = useState<BookingForm>(emptyForm());
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [drawerBooking, setDrawerBooking] = useState<Booking | null>(null);

  // Booking modal extra state
  const [memberSearch, setMemberSearch] = useState('');
  const [showMemberDrop, setShowMemberDrop] = useState(false);
  const [courtSearch, setCourtSearch] = useState('');
  const [showCourtDrop, setShowCourtDrop] = useState(false);
  const [addOnQty, setAddOnQty] = useState<Record<string, number>>({});
  const [addonStockById, setAddonStockById] = useState<Record<string, number>>({});
  const [quotedTotal, setQuotedTotal] = useState<number | null>(null);
  const [quotedCourtAmount, setQuotedCourtAmount] = useState<number | null>(null);
  const [quotedDiscountAmount, setQuotedDiscountAmount] = useState<number | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [equipmentSearch, setEquipmentSearch] = useState('');
  const [showEquipmentDrop, setShowEquipmentDrop] = useState(false);
  const memberSearchRef = useRef<HTMLInputElement>(null);
  const courtSearchWrapRef = useRef<HTMLDivElement>(null);
  const equipmentSearchWrapRef = useRef<HTMLDivElement>(null);
  const lastQuoteKeyRef = useRef<string | null>(null);
  const quotedTotalRef = useRef<number | null>(null);

  const hasCompleteQuoteSelection = Boolean(
    modalOpen && form.courtId && form.date && form.startTime && form.duration
  );

  const stats = useMemo(() => ({
    total: bookings.length,
    confirmed: bookings.filter(b => b.status === 'Confirmed').length,
    failed: bookings.filter(b => b.paymentStatus === 'Failed').length,
    cancelled: bookings.filter(b => b.status === 'Cancelled').length,
  }), [bookings]);

  const filtered = useMemo(() => {
    return bookings.filter(b => {
      const q = search.toLowerCase();
      if (q && !b.memberName.toLowerCase().includes(q) && !b.bookingId.toLowerCase().includes(q) && !b.courtName.toLowerCase().includes(q)) return false;
      if (filterCourt && b.courtId !== filterCourt) return false;
      if (filterPayment && b.paymentStatus !== filterPayment) return false;
      if (filterDate && b.date !== filterDate) return false;
      if (!matchesBookingTimeframe(b, filterTimeframe)) return false;
      return true;
    });
  }, [bookings, search, filterCourt, filterPayment, filterDate, filterTimeframe]);

  const exportFilteredBookings = () => {
    const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Booking ID', 'Member', 'Court', 'Date', 'Start Time', 'End Time', 'Status', 'Payment Status', 'Amount (BHD)'],
      ...filtered.map(b => [
        b.bookingId,
        b.memberName,
        b.courtName,
        b.date,
        b.startTime,
        b.endTime,
        b.status,
        b.paymentStatus,
        b.totalAmount,
      ]),
    ];
    const csv = rows.map(r => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast({ type: 'success', title: 'Export ready', message: `${filtered.length} booking${filtered.length === 1 ? '' : 's'} exported.` });
  };

  const openAdd = () => {
    setEditBooking(null);
    setForm(emptyForm());
    setFormErrors({});
    setAddOnQty({});
    setAddonStockById({});
    setQuotedTotal(null);
    setQuotedCourtAmount(null);
    setQuotedDiscountAmount(null);
    setQuoteError(null);
    lastQuoteKeyRef.current = null;
    quotedTotalRef.current = null;
    setMemberSearch('');
    setShowMemberDrop(false);
    setCourtSearch('');
    setShowCourtDrop(false);
    setEquipmentSearch('');
    setShowEquipmentDrop(false);
    setModalOpen(true);
    void refreshMembers().catch(() => undefined);
    void refreshBookings().catch(() => undefined);
  };

  const openEdit = (b: Booking) => {
    setEditBooking(b);
    const [sh, sm] = b.startTime.split(':').map(Number);
    const [eh, em] = b.endTime.split(':').map(Number);
    const durMins = (eh * 60 + em) - (sh * 60 + sm);
    const duration = durMins > 0 ? durMins : 60;
    const qty: Record<string, number> = {};
    if (b.addonItems?.length) {
      b.addonItems.forEach((item) => {
        qty[addonLineKey(item.equipmentId, item.fulfillmentType === 'SALE' ? 'SALE' : 'RENT')] = item.quantity;
      });
    } else {
      b.addOns.forEach((id) => {
        const key = addonLineKey(id, 'RENT');
        qty[key] = (qty[key] || 0) + 1;
      });
    }
    setAddOnQty(qty);
    setMemberSearch('');
    setShowMemberDrop(false);
    setCourtSearch('');
    setShowCourtDrop(false);
    setEquipmentSearch('');
    setShowEquipmentDrop(false);
    setForm({
      memberId: b.memberId, memberName: b.memberName,
      courtId: b.courtId, courtName: b.courtName,
      date: b.date, startTime: b.startTime, duration,
      status: b.status, paymentStatus: b.paymentStatus, notes: b.notes || '',
      adminDiscountPercent: '',
    });
    setQuotedCourtAmount(null);
    setQuotedTotal(null);
    setQuotedDiscountAmount(b.discountAmount ?? null);
    setQuoteError(null);
    lastQuoteKeyRef.current = null;
    quotedTotalRef.current = null;
    setFormErrors({});
    setModalOpen(true);
  };

  const stockForLine = (equipmentId: string, type: AddonFulfillment) => {
    const key = addonLineKey(equipmentId, type);
    if (addonStockById[key] != null) return addonStockById[key];
    const eq = equipment.find(e => e.equipmentId === equipmentId);
    if (type === 'SALE') {
      const packSize = Math.max(1, eq?.salePackSize ?? 1);
      return Math.floor((eq?.available ?? 0) / packSize);
    }
    return eq?.available ?? 0;
  };

  const updateQty = (equipmentId: string, type: AddonFulfillment, delta: number) => {
    const key = addonLineKey(equipmentId, type);
    const max = stockForLine(equipmentId, type);
    setAddOnQty(prev => {
      const cur = prev[key] || 0;
      let next = Math.max(0, cur + delta);
      next = Math.min(next, max);
      if (next <= 0) {
        const rest = { ...prev };
        delete rest[key];
        return rest;
      }
      return { ...prev, [key]: next };
    });
  };

  const priceCalc = useMemo(() => {
    if (!form.courtId || !form.startTime) return { courtPrice: 0, addOnPrice: 0, subtotal: 0 };
    const courtPrice = quotedCourtAmount ?? estimateCourtPrice(
      form.courtId, form.startTime, form.duration, courts, courtSlots
    );
    const addOnPrice = Object.entries(addOnQty).reduce((sum, [key, qty]) => {
      if (qty <= 0) return sum;
      const { equipmentId, fulfillmentType } = parseAddonLineKey(key);
      return sum + addonLineAmount(equipmentId, qty, form.duration, equipment, fulfillmentType);
    }, 0);
    return { courtPrice, addOnPrice, subtotal: courtPrice + addOnPrice };
  }, [
    form.courtId, form.startTime, form.duration, addOnQty, equipment,
    quotedCourtAmount, courts, courtSlots,
  ]);

  useEffect(() => {
    if (!modalOpen || !form.courtId || !form.date || !form.startTime || !form.duration) {
      setQuoteError(null);
      lastQuoteKeyRef.current = null;
      if (!modalOpen || !form.courtId || !form.date || !form.startTime) {
        setQuotedTotal(null);
        setQuotedCourtAmount(null);
        setQuotedDiscountAmount(null);
        quotedTotalRef.current = null;
        setAddonStockById({});
      }
      return;
    }

    const addonItems = addonItemsFromQty(addOnQty);
    const discountPercent = !editBooking && form.adminDiscountPercent
      ? Number(form.adminDiscountPercent)
      : undefined;
    const addonKey = addonItems
      .map((item) => `${item.equipmentId}:${item.fulfillmentType}:${item.quantity}`)
      .sort()
      .join(',');
    const quoteKey = [
      form.courtId,
      form.date,
      form.startTime,
      String(form.duration),
      addonKey,
      discountPercent != null && Number.isFinite(discountPercent) ? String(discountPercent) : '',
      editBooking?.bookingId ?? '',
    ].join('|');

    if (quoteKey === lastQuoteKeyRef.current && quotedTotalRef.current != null) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const quote = await adminApi.quoteBooking({
          courtId: form.courtId,
          startTime: `${form.date}T${form.startTime}:00.000Z`,
          durationMinutes: form.duration,
          ...(editBooking?.bookingId ? { excludeBookingId: editBooking.bookingId } : {}),
          ...(addonItems.length ? { addonItems } : {}),
          ...(discountPercent != null && Number.isFinite(discountPercent)
            ? { adminDiscountPercent: discountPercent }
            : {})
        }) as {
          totalAmount?: number;
          subtotalMinor?: string;
          discountMinor?: string;
          totalMinor?: string;
          appliedAdminDiscountPercent?: number | null;
          addonLines?: Array<{ equipmentId: string; lineTotalMinor?: string }>;
          addonAvailability?: Array<{
            equipmentId: string;
            availableQuantity?: number;
            availableRentQuantity?: number;
            availableSalePacks?: number;
            rentEnabled?: boolean;
            saleEnabled?: boolean;
          }>;
        };
        if (cancelled) return;
        const { total, courtPrice, discount } = parseQuoteAmounts(quote);
        setQuotedCourtAmount(courtPrice);
        setQuotedTotal(total);
        setQuotedDiscountAmount(discount);
        quotedTotalRef.current = total;
        lastQuoteKeyRef.current = quoteKey;
        setQuoteError(null);
        const stock: Record<string, number> = {};
        for (const row of quote.addonAvailability ?? []) {
          stock[addonLineKey(row.equipmentId, 'RENT')] = Math.max(0, Number(row.availableRentQuantity ?? row.availableQuantity ?? 0));
          stock[addonLineKey(row.equipmentId, 'SALE')] = Math.max(0, Number(row.availableSalePacks ?? 0));
        }
        setAddonStockById(stock);
        setAddOnQty((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const [id, qty] of Object.entries(next)) {
            const max = stock[id];
            if (max != null && qty > max) {
              next[id] = max;
              changed = true;
            }
            if (max === 0) {
              delete next[id];
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      } catch (error: unknown) {
        if (cancelled) return;
        setQuotedTotal(null);
        setQuotedCourtAmount(null);
        setQuotedDiscountAmount(null);
        quotedTotalRef.current = null;
        lastQuoteKeyRef.current = null;
        setAddonStockById({});
        const message = error instanceof Error && error.message
          ? error.message
          : 'This time and duration combination is not available.';
        setQuoteError(message);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [modalOpen, form.courtId, form.startTime, form.date, form.duration, form.adminDiscountPercent, addOnQty, editBooking?.bookingId]);

  const selectedMember = members.find(m => m.memberId === form.memberId);
  const selectedCourt = courts.find(c => c.courtId === form.courtId);
  const localDiscountEstimate = !editBooking && form.adminDiscountPercent
    ? (priceCalc.courtPrice * Number(form.adminDiscountPercent)) / 100
    : 0;
  const displayDiscount = quotedDiscountAmount ?? localDiscountEstimate;
  const finalTotal = quotedTotal != null
    ? quotedTotal
    : Math.max(0, priceCalc.subtotal - localDiscountEstimate);

  const activeCourts = useMemo(() => courts.filter(c => c.status === 'Active'), [courts]);
  const activeMembers = useMemo(
    () => members.filter(m => m.status === 'Active' && m.accountRole === 'MEMBER'),
    [members]
  );

  const filteredCourtSuggestions = useMemo(() => {
    const q = courtSearch.trim().toLowerCase();
    const list: Court[] = q
      ? activeCourts.filter(c =>
        c.name.toLowerCase().includes(q) ||
        c.courtId.toLowerCase().includes(q) ||
        c.indoorOutdoor.toLowerCase().includes(q) ||
        c.courtType.toLowerCase().includes(q)
      )
      : activeCourts;
    return list.slice(0, 8);
  }, [activeCourts, courtSearch]);

  const filteredMemberSuggestions = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return activeMembers;
    return activeMembers.filter(m =>
      m.fullName.toLowerCase().includes(q) ||
      m.memberId.toLowerCase().includes(q) ||
      (m.email ?? '').toLowerCase().includes(q)
    );
  }, [activeMembers, memberSearch]);

  const availableEquipment = useMemo(() => {
    const hasWindowStock = Object.keys(addonStockById).length > 0;
    return equipment.filter((e) => {
      const rentOk = e.rentEnabled !== false && (hasWindowStock
        ? (addonStockById[addonLineKey(e.equipmentId, 'RENT')] ?? 0) > 0
        : e.available > 0);
      const saleOk = Boolean(e.saleEnabled) && (hasWindowStock
        ? (addonStockById[addonLineKey(e.equipmentId, 'SALE')] ?? 0) > 0
        : Math.floor(e.available / Math.max(1, e.salePackSize ?? 1)) > 0);
      return rentOk || saleOk;
    });
  }, [equipment, addonStockById]);

  const equipmentAddSuggestions = useMemo(() => {
    const q = equipmentSearch.trim().toLowerCase();
    const list = q
      ? availableEquipment.filter(e =>
        e.name.toLowerCase().includes(q) ||
        e.equipmentId.toLowerCase().includes(q)
      )
      : availableEquipment;
    return list.slice(0, 8);
  }, [availableEquipment, equipmentSearch]);

  const addedEquipmentLines = useMemo(() => {
    return Object.entries(addOnQty)
      .filter(([, q]) => q > 0)
      .map(([key, qty]) => {
        const { equipmentId, fulfillmentType } = parseAddonLineKey(key);
        const eq = equipment.find(e => e.equipmentId === equipmentId);
        return eq ? { eq, qty, fulfillmentType, key } : null;
      })
      .filter((x): x is { eq: Equipment; qty: number; fulfillmentType: AddonFulfillment; key: string } => x !== null)
      .sort((a, b) => a.eq.name.localeCompare(b.eq.name) || a.fulfillmentType.localeCompare(b.fulfillmentType));
  }, [addOnQty, equipment]);

  const selectionOverlapsExistingBooking = (
    startTime = form.startTime,
    duration = form.duration,
    courtId = form.courtId,
    date = form.date,
  ): boolean => {
    if (!date || !courtId || !startTime) return false;
    const s0 = timeToMinutes(startTime);
    const s1 = timeToMinutes(computeEndTime(startTime, duration));
    return bookings.some(b => {
      if (b.courtId !== courtId || b.date !== date || b.status === 'Cancelled') return false;
      if (editBooking && b.bookingId === editBooking.bookingId) return false;
      const b0 = timeToMinutes(b.startTime);
      const b1 = timeToMinutes(b.endTime);
      return intervalsOverlap(b0, b1, s0, s1);
    });
  };

  const startTimeOptions = useMemo(() => {
    if (!form.courtId || !form.date) return [] as { value: string; booked: boolean; label: string }[];

    const [y, mo, d] = form.date.split('-').map(Number);
    const dayOfWeek = new Date(y, mo - 1, d).getDay();

    const templateStarts = courtSlots
      .filter(s => {
        if (s.courtId !== form.courtId || !s.isActive || s.isBlocked) return false;
        if (typeof s.dayOfWeek === 'number') return s.dayOfWeek === dayOfWeek;
        return true;
      })
      .map(s => s.startTime);

    const uniqueStarts = [...new Set(templateStarts)].sort(
      (a, b) => timeToMinutes(a) - timeToMinutes(b)
    );

    // Keep current selection visible when editing or after a duration change.
    if (form.startTime && !uniqueStarts.includes(form.startTime)) {
      uniqueStarts.push(form.startTime);
      uniqueStarts.sort((a, b) => timeToMinutes(a) - timeToMinutes(b));
    }

    return uniqueStarts.map(value => {
      const booked = selectionOverlapsExistingBooking(value, form.duration, form.courtId, form.date);
      return {
        value,
        booked,
        label: booked
          ? `${formatTime12h(value)} — Booked`
          : formatTime12h(value),
      };
    });
    // selectionOverlapsExistingBooking closes over bookings/editBooking; list those deps explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.courtId, form.date, form.duration, form.startTime, courtSlots, bookings, editBooking?.bookingId]);

  // If duration/court/date change makes the selected start booked, clear it so admin cannot keep a conflicted slot.
  useEffect(() => {
    if (!modalOpen || !form.startTime || !form.courtId || !form.date) return;
    if (!selectionOverlapsExistingBooking()) return;
    setForm(p => ({ ...p, startTime: '' }));
    setQuoteError(null);
    lastQuoteKeyRef.current = null;
    quotedTotalRef.current = null;
    setFormErrors(prev => ({
      ...prev,
      startTime: 'That start time is already booked for this court. Choose a free slot.',
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen, form.duration, form.courtId, form.date, bookings, editBooking?.bookingId]);

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.memberId) errs.memberId = 'Please select a member.';
    if (!form.courtId) errs.courtId = 'Please select a court.';
    if (!form.date) errs.date = 'Date is required.';
    if (!form.startTime) errs.startTime = 'Start time is required.';
    if (form.courtId && form.date && form.startTime) {
      if (selectionOverlapsExistingBooking()) {
        errs.startTime = 'This time range overlaps another booking on this court and date.';
      }
    }
    if (quoteError) {
      errs.quote = quoteError;
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const member = members.find(m => m.memberId === form.memberId);

      if (editBooking) {
        await adminApi.patchBooking(editBooking.bookingId, {
          startTime: `${form.date}T${form.startTime}:00.000Z`,
          durationMinutes: form.duration,
          status: form.status === 'Cancelled' ? 'CANCELLED' : form.status === 'Completed' ? 'COMPLETED' : 'CONFIRMED',
          paymentStatus: form.paymentStatus === 'Pending'
            ? 'PENDING'
            : form.paymentStatus === 'Failed'
              ? 'FAILED'
              : form.paymentStatus === 'Cancelled'
                ? 'CANCELLED'
                : form.paymentStatus === 'Refunded'
                  ? 'REFUNDED'
                  : 'CONFIRMED',
          notes: form.notes ?? '',
          addonItems: addonItemsFromQty(addOnQty)
        });
        await refreshBookings();
        showToast({ type: 'success', title: t('toastUpdated') });
      } else {
        const discountPercent = form.adminDiscountPercent
          ? Number(form.adminDiscountPercent)
          : undefined;
        await adminApi.createBooking({
          courtId: form.courtId,
          startTime: `${form.date}T${form.startTime}:00.000Z`,
          durationMinutes: form.duration,
          playerName: member?.fullName || form.memberName,
          playerEmail: member?.email,
          memberId: form.memberId || null,
          guestVerified: true,
          notes: form.notes || undefined,
          addonItems: addonItemsFromQty(addOnQty),
          paymentMethod: 'CASH_ON_ARRIVAL',
          ...(discountPercent != null && Number.isFinite(discountPercent)
            ? { adminDiscountPercent: discountPercent }
            : {})
        });
        await refreshBookings();
        const isFree = discountPercent === 100 || finalTotal === 0;
        showToast({
          type: 'success',
          title: t('toastCreated'),
          message: isFree
            ? t('toastCreatedFree', { name: member?.fullName ?? form.memberName, date: formatDate(form.date) })
            : t('toastCreatedCash', { name: member?.fullName ?? form.memberName, date: formatDate(form.date) }),
        });
      }
      setModalOpen(false);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: editBooking ? 'Unable to update booking' : 'Unable to create booking', message });
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelConfirm) return;
    const reason = cancelReason.trim();
    if (reason.length < 3) {
      showToast({ type: 'error', title: 'Reason required', message: 'Enter a cancellation reason (at least 3 characters).' });
      return;
    }
    setCancelling(true);
    try {
      await adminApi.cancelBooking(cancelConfirm.bookingId, reason);
      await refreshBookings();
      showToast({ type: 'success', title: 'Booking cancelled' });
      setCancelConfirm(null);
      setCancelReason('');
      if (drawerBooking?.bookingId === cancelConfirm.bookingId) setDrawerBooking(null);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to cancel booking', message });
    } finally {
      setCancelling(false);
    }
  };

  // Close searchable dropdowns when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      const memberWrap = memberSearchRef.current?.closest('.member-search-container');
      if (!memberWrap?.contains(t)) setShowMemberDrop(false);
      if (courtSearchWrapRef.current && !courtSearchWrapRef.current.contains(t)) setShowCourtDrop(false);
      if (equipmentSearchWrapRef.current && !equipmentSearchWrapRef.current.contains(t)) setShowEquipmentDrop(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const columns = [
    { key: 'bookingId', header: 'Booking ID', render: (v: unknown) => <span className="font-mono text-xs text-slate-500">{v as string}</span> },
    { key: 'memberName', header: 'Member', render: (v: unknown) => <span className="font-medium">{v as string}</span>, sortable: true },
    { key: 'courtName', header: 'Court', sortable: true },
    { key: 'date', header: 'Date', render: (v: unknown) => formatDate(v as string), sortable: true },
    { key: 'startTime', header: 'Time', render: (_v: unknown, row: Booking) => `${formatTime12h(row.startTime)}–${formatTime12h(row.endTime)}` },
    { key: 'duration', header: 'Duration', render: (v: unknown) => formatDuration(v as number) },
    { key: 'totalAmount', header: 'Amount', render: (v: unknown) => <span className="font-semibold">{formatCurrency(v as number)}</span>, sortable: true },
    { key: 'paymentStatus', header: 'Payment', render: (v: unknown) => <PaymentStatusBadge status={v as PaymentStatus} /> },
    {
      key: 'actions', header: 'Action', render: (_v: unknown, row: Booking) => (
        <div className="flex gap-1" onClick={e => e.stopPropagation()}>
          <button className="p-1.5 rounded-lg text-slate-400 hover:text-navy-700 hover:bg-slate-100 transition-colors" onClick={() => setDrawerBooking(row)}>
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button className="p-1.5 rounded-lg text-slate-400 hover:text-navy-700 hover:bg-slate-100 transition-colors" onClick={() => openEdit(row)}>
            <Edit className="w-3.5 h-3.5" />
          </button>
          {row.status !== 'Cancelled' && (
            <button className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => { setCancelReason(''); setCancelConfirm(row); }}>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )
    },
  ];

  return (
    <div className="space-y-5">
      {/* Hero header — aligned with SchedulePage */}
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
        <div className="h-[3px]" style={{ background: 'linear-gradient(90deg, #b07d26 0%, #fdc425 50%, transparent 100%)' }} />
        <div className="relative bg-gradient-to-br from-white via-slate-50/35 to-[rgba(253,196,37,0.07)]">
          <div className="flex flex-col gap-6 px-7 py-7 lg:flex-row lg:items-stretch lg:gap-0 lg:py-6">
            <div className="flex min-w-0 flex-1 flex-shrink-0 items-center gap-5 lg:pr-8">
              <div className="relative flex-shrink-0">
                <div className="absolute inset-0 rounded-2xl opacity-35 blur-lg" style={{ backgroundColor: '#fdc425' }} />
                <div
                  className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-yellow-200/70 shadow-sm"
                  style={{ background: 'linear-gradient(135deg, rgba(253,196,37,0.22) 0%, rgba(176,125,38,0.14) 100%)' }}
                >
                  <CalendarDays className="h-7 w-7" style={{ color: '#b07d26' }} strokeWidth={2} />
                </div>
              </div>
              <div className="min-w-0">
                <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.2em]" style={{ color: '#b07d26' }}>
                  {t('eyebrow')}
                </p>
                <h1 className="font-display text-[26px] font-bold leading-none tracking-tight text-navy-900 sm:text-[28px]">
                  {t('title')}
                </h1>
                <p className="mt-3 max-w-md text-[12px] leading-snug text-slate-500">
                  {t('subtitle')}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50/90 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_0_2px_rgba(16,185,129,0.25)]" />
                    {t('statsConfirmed', { count: stats.confirmed })}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-red-100 bg-red-50/90 px-2.5 py-1 text-[11px] font-semibold text-red-700">
                    <AlertCircle className="h-3 w-3 shrink-0 opacity-80" strokeWidth={2.5} />
                    {t('statsFailedPayments', { count: stats.failed })}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                    <XCircle className="h-3 w-3 shrink-0 text-slate-400" strokeWidth={2.5} />
                    {t('statsCancelled', { count: stats.cancelled })}
                  </span>
                </div>
              </div>
            </div>

            <div className="hidden w-px shrink-0 self-stretch bg-gradient-to-b from-transparent via-slate-200/90 to-transparent lg:block" aria-hidden />

            <div className="w-full max-w-[11.5rem] sm:max-w-[13rem] lg:flex-shrink-0 lg:pl-8">
              <div className="group relative overflow-hidden rounded-xl border border-slate-100/90 bg-white/90 px-3.5 py-3 shadow-sm backdrop-blur-[2px] transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-200 hover:shadow-md sm:px-4 sm:py-3.5">
                <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-navy-700 via-navy-500 to-slate-400 opacity-90" aria-hidden />
                <div className="flex items-center gap-3 pt-0.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-100 ring-1 ring-black/[0.05] transition-transform duration-200 group-hover:scale-[1.03]">
                    <BookOpen className="h-[18px] w-[18px] text-navy-700" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-slate-400">{t('statsTotal')}</p>
                    <p className="mt-1.5 font-display text-xl font-bold tabular-nums leading-none tracking-tight text-navy-900">{stats.total}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-100 shadow-card">
        <div className="p-4 border-b border-slate-100">
          <SearchAndFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search by member, booking ID, court..."
            leadingContent={
              <div
                className="flex w-full items-center gap-0.5 rounded-full border border-slate-200 bg-slate-50/90 p-0.5 md:w-auto md:shrink-0"
                role="tablist"
                aria-label="Booking period"
              >
                {BOOKING_TIMEFRAME_PILLS.map(pill => {
                  const active = filterTimeframe === pill.value;
                  return (
                    <button
                      key={pill.value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFilterTimeframe(pill.value)}
                      className={`flex-1 rounded-full px-2 py-1.5 text-xs font-semibold transition-all md:flex-none md:px-3.5 ${
                        active
                          ? 'bg-navy-900 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-white hover:text-navy-800'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
            }
            filters={[
              { key: 'court', label: 'All Courts', options: courts.map(c => ({ value: c.courtId, label: c.name })), value: filterCourt, onChange: setFilterCourt },
              { key: 'payment', label: 'Payment Status', options: PAYMENT_STATUSES.map(s => ({ value: s, label: s })), value: filterPayment, onChange: setFilterPayment },
            ]}
            rightContent={
              <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  type="date"
                  value={filterDate}
                  onChange={e => setFilterDate(e.target.value)}
                  wrapperClassName="w-full min-w-0"
                  className="w-full min-w-0 max-w-full text-sm sm:w-36"
                />
                <button
                  type="button"
                  onClick={exportFilteredBookings}
                  className="inline-flex w-full items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 hover:border-slate-300 transition-colors sm:w-auto"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export
                </button>
                <Button
                  variant="gold"
                  size="sm"
                  icon={<Plus className="w-4 h-4" />}
                  onClick={openAdd}
                  className="w-full sm:w-auto"
                >
                  {t('newBooking')}
                </Button>
              </div>
            }
          />
        </div>
        <DataTable
          columns={columns as never}
          data={filtered as never}
          keyField="bookingId"
          emptyMessage="No bookings match your filters."
          onRowClick={(row) => setDrawerBooking(row as unknown as Booking)}
        />
      </div>

      {/* ── Redesigned Add/Edit Booking Modal ── */}
      {modalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-[3px]"
            onClick={() => setModalOpen(false)}
          />

          {/* Modal panel */}
          <div className="relative bg-white w-full max-w-5xl rounded-xl shadow-2xl shadow-slate-900/10 flex flex-col max-h-[90vh] overflow-hidden">

            {/* ── Header ── */}
            <div className="flex items-center justify-between px-8 py-6 border-b border-slate-200/70 bg-white z-10 flex-shrink-0">
              <div>
                <h2 className="font-display text-2xl font-bold text-navy-900 leading-tight">
                  {editBooking ? 'Edit Booking' : 'New Booking'}
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  {editBooking ? 'Update reservation details and add-ons.' : 'Create a new court reservation and manage add-ons.'}
                </p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* ── Scrollable body ── */}
            <div className="flex-1 overflow-y-auto bg-slate-50/50 min-h-0">
              <div className="flex flex-col lg:flex-row min-h-full">

                {/* ── Left: Form ── */}
                <div className="flex-1 p-8 border-r border-slate-200/70 space-y-6">

                  {/* Member & Court row */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                    {/* Member search */}
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        Member <span className="text-red-400">*</span>
                      </label>

                      {form.memberId ? (
                        /* Selected member chip */
                        <div className="flex items-center gap-3 p-3 rounded-lg bg-white border border-slate-200 shadow-sm">
                          <div className="w-9 h-9 rounded-full bg-gold-100 text-gold-700 flex items-center justify-center font-bold text-sm flex-shrink-0">
                            {selectedMember?.firstName[0]}{selectedMember?.lastName[0]}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-navy-900 truncate">{form.memberName}</div>
                            <div className="text-xs text-gold-600 font-medium">{selectedMember?.membershipType} Member</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => { setForm(p => ({ ...p, memberId: '', memberName: '' })); setMemberSearch(''); }}
                            className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        /* Search input + dropdown */
                        <div className="member-search-container relative">
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                            <input
                              ref={memberSearchRef}
                              type="text"
                              value={memberSearch}
                              onChange={e => { setMemberSearch(e.target.value); setShowMemberDrop(true); }}
                              onFocus={() => setShowMemberDrop(true)}
                              placeholder="Search members by name, email, or ID..."
                              className="block w-full pl-9 pr-9 py-2.5 border border-slate-200 rounded-lg bg-white text-slate-800 text-sm placeholder:text-slate-400 focus:ring-2 focus:ring-gold-300/50 focus:border-gold-400 transition-all outline-none"
                              aria-expanded={showMemberDrop}
                              aria-controls="member-search-listbox"
                              aria-autocomplete="list"
                            />
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                          </div>
                          {showMemberDrop && (
                            <div
                              id="member-search-listbox"
                              role="listbox"
                              className="absolute top-full left-0 right-0 mt-1 bg-white rounded-lg border border-slate-200 shadow-modal z-20 overflow-hidden max-h-56 overflow-y-auto"
                            >
                              {filteredMemberSuggestions.length === 0 ? (
                                <p className="px-4 py-3 text-sm text-slate-500">
                                  {activeMembers.length === 0 ? 'No active members.' : 'No members match your search.'}
                                </p>
                              ) : (
                                filteredMemberSuggestions.map(m => (
                                  <button
                                    key={m.memberId}
                                    type="button"
                                    role="option"
                                    onMouseDown={() => {
                                      setForm(p => ({ ...p, memberId: m.memberId, memberName: m.fullName }));
                                      setMemberSearch('');
                                      setShowMemberDrop(false);
                                    }}
                                    className="flex items-center gap-3 px-4 py-2.5 w-full text-left hover:bg-slate-50 transition-colors border-b border-slate-50 last:border-0"
                                  >
                                    <div className="w-8 h-8 rounded-full bg-gold-100 text-gold-700 flex items-center justify-center font-bold text-xs flex-shrink-0">
                                      {m.firstName[0]}{m.lastName[0]}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="text-sm font-medium text-navy-900 truncate">{m.fullName}</div>
                                      <div className="text-xs text-gold-600">{m.membershipType} Member · <span className="text-slate-500 font-mono">{m.memberId}</span></div>
                                    </div>
                                  </button>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      )}
                      {formErrors.memberId && <p className="text-xs text-red-500 flex items-center gap-1"><X className="w-3 h-3" />{formErrors.memberId}</p>}
                    </div>

                    {/* Court search */}
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        Court <span className="text-red-400">*</span>
                      </label>
                      {form.courtId ? (
                        <div className="flex items-center gap-3 p-3 rounded-lg bg-white border border-slate-200 shadow-sm">
                          <div className="w-9 h-9 rounded-lg bg-navy-100 text-navy-700 flex items-center justify-center flex-shrink-0">
                            <MapPin className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-navy-900 truncate">{(selectedCourt?.name ?? form.courtName) || 'Court'}</div>
                            <div className="text-xs text-slate-500">
                              {selectedCourt ? `${selectedCourt.indoorOutdoor} · ${selectedCourt.courtType}` : form.courtName ? 'Selected court' : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setForm(p => ({ ...p, courtId: '', courtName: '', date: '', startTime: '', duration: 60 }));
                              setCourtSearch('');
                            }}
                            className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                            aria-label="Clear court"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="court-search-container relative" ref={courtSearchWrapRef}>
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                            <input
                              type="text"
                              value={courtSearch}
                              onChange={e => { setCourtSearch(e.target.value); setShowCourtDrop(true); }}
                              onFocus={() => setShowCourtDrop(true)}
                              placeholder="Search courts by name, type, or ID..."
                              className="block w-full pl-9 pr-9 py-2.5 border border-slate-200 rounded-lg bg-white text-slate-800 text-sm placeholder:text-slate-400 focus:ring-2 focus:ring-gold-300/50 focus:border-gold-400 transition-all outline-none"
                              aria-expanded={showCourtDrop}
                              aria-controls="court-search-listbox"
                              aria-autocomplete="list"
                            />
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                          </div>
                          {showCourtDrop && (
                            <div
                              id="court-search-listbox"
                              role="listbox"
                              className="absolute top-full left-0 right-0 mt-1 bg-white rounded-lg border border-slate-200 shadow-modal z-20 overflow-hidden max-h-56 overflow-y-auto"
                            >
                              {filteredCourtSuggestions.length === 0 ? (
                                <p className="px-4 py-3 text-sm text-slate-500">No courts match your search.</p>
                              ) : (
                                filteredCourtSuggestions.map(c => (
                                  <button
                                    key={c.courtId}
                                    type="button"
                                    role="option"
                                    onMouseDown={() => {
                                      const def = pickDefaultSlotTimes(courtSlots, c.courtId);
                                      setForm(p => ({
                                        ...p,
                                        courtId: c.courtId,
                                        courtName: c.name,
                                        startTime: '',
                                        duration: def.duration,
                                      }));
                                      setCourtSearch('');
                                      setShowCourtDrop(false);
                                    }}
                                    className="flex items-center gap-3 px-4 py-2.5 w-full text-left hover:bg-slate-50 transition-colors border-b border-slate-50 last:border-0"
                                  >
                                    <div className="w-8 h-8 rounded-lg bg-navy-50 text-navy-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">
                                      {c.name.slice(0, 2).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="text-sm font-medium text-navy-900 truncate">{c.name}</div>
                                      <div className="text-xs text-slate-500">{c.indoorOutdoor} · {formatCurrency(c.baseHourlyPrice)}/hr</div>
                                    </div>
                                  </button>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      )}
                      {formErrors.courtId && <p className="text-xs text-red-500 flex items-center gap-1"><X className="w-3 h-3" />{formErrors.courtId}</p>}
                    </div>
                  </div>

                  {/* Date, start time, and duration */}
                  <div className="flex flex-col gap-6">
                    {/* Date */}
                    <div className="space-y-2 max-w-md">
                      <label className={`block text-xs font-semibold uppercase tracking-wider ${form.courtId ? 'text-slate-500' : 'text-slate-400'}`}>
                        Date <span className="text-red-400">*</span>
                      </label>
                      <div className="relative">
                        <Calendar className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none ${form.courtId ? 'text-slate-400' : 'text-slate-300'}`} />
                        <input
                          type="date"
                          value={form.date}
                          onChange={e => setForm(p => ({ ...p, date: e.target.value }))}
                          disabled={!form.courtId}
                          className="block w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-lg bg-white text-slate-800 text-sm outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 disabled:border-slate-100 enabled:focus:ring-2 enabled:focus:ring-gold-300/50 enabled:focus:border-gold-400 transition-all enabled:cursor-pointer"
                        />
                      </div>
                      {formErrors.date && <p className="text-xs text-red-500 flex items-center gap-1"><X className="w-3 h-3" />{formErrors.date}</p>}
                    </div>

                    {/* Start time & duration */}
                    <div className="grid max-w-xl grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <label
                          className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${form.courtId && form.date ? 'text-slate-500' : 'text-slate-400'}`}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          Start time <span className="text-red-400">*</span>
                        </label>
                        <select
                          value={form.startTime}
                          disabled={!form.courtId || !form.date}
                          onChange={e => {
                            const next = e.target.value;
                            const option = startTimeOptions.find(o => o.value === next);
                            if (option?.booked) return;
                            setForm(p => ({ ...p, startTime: next }));
                            setFormErrors(prev => {
                              if (!prev.startTime) return prev;
                              const { startTime: _removed, ...rest } = prev;
                              return rest;
                            });
                          }}
                          className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition-all enabled:cursor-pointer enabled:focus:border-gold-400 enabled:focus:ring-2 enabled:focus:ring-gold-300/50 disabled:cursor-not-allowed disabled:border-slate-100 disabled:bg-slate-50 disabled:text-slate-400"
                        >
                          <option value="">
                            {!form.courtId || !form.date
                              ? 'Select court and date first'
                              : startTimeOptions.length === 0
                                ? 'No slots for this day'
                                : 'Select a free start time'}
                          </option>
                          {startTimeOptions.map(opt => (
                            <option key={opt.value} value={opt.value} disabled={opt.booked}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className={`block text-xs font-semibold uppercase tracking-wider ${form.courtId && form.date ? 'text-slate-500' : 'text-slate-400'}`}>
                          Duration (minutes) <span className="text-red-400">*</span>
                        </label>
                        <select
                          value={form.duration}
                          disabled={!form.courtId || !form.date}
                          onChange={e => setForm(p => ({ ...p, duration: Number(e.target.value) }))}
                          className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition-all enabled:cursor-pointer enabled:focus:border-gold-400 enabled:focus:ring-2 enabled:focus:ring-gold-300/50 disabled:cursor-not-allowed disabled:border-slate-100 disabled:bg-slate-50 disabled:text-slate-400"
                        >
                          {[60, 90, 120, 150, 180].map(m => (
                            <option key={m} value={m}>{m} min</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {form.courtId && form.date && startTimeOptions.some(o => o.booked) && (
                      <p className="text-xs text-slate-500">
                        Booked start times are disabled for this court and date (based on the selected duration).
                      </p>
                    )}
                    {formErrors.startTime && (
                      <p className="text-xs text-red-500 flex items-center gap-1">
                        <X className="h-3 w-3" />{formErrors.startTime}
                      </p>
                    )}
                    {(hasCompleteQuoteSelection && (quoteError || formErrors.quote)) && (
                      <p className="text-xs text-red-500 flex items-start gap-1">
                        <X className="h-3 w-3 mt-0.5 flex-shrink-0" />
                        <span>{quoteError || formErrors.quote}</span>
                      </p>
                    )}
                  </div>

                  <hr className="border-slate-200/70" />

                  {/* Equipment & Add-ons — search to add, then adjust quantity */}
                  <div className="space-y-4">
                    <h3 className="text-[15px] font-semibold text-navy-900 flex items-center gap-2">
                      <ShoppingBag className="w-4.5 h-4.5 text-gold-500" />
                      Equipment &amp; Add-ons
                    </h3>
                    {availableEquipment.length === 0 ? (
                      <p className="text-sm text-slate-400 italic">No equipment available.</p>
                    ) : (
                      <>
              <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Add equipment
                  </label>
                          <div ref={equipmentSearchWrapRef} className="relative">
                            <div className="relative">
                              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                              <input
                                type="text"
                                value={equipmentSearch}
                                onChange={e => { setEquipmentSearch(e.target.value); setShowEquipmentDrop(true); }}
                                onFocus={() => setShowEquipmentDrop(true)}
                                placeholder="Search by name or ID…"
                                className="block w-full pl-9 pr-9 py-2.5 border border-slate-200 rounded-lg bg-white text-slate-800 text-sm placeholder:text-slate-400 focus:ring-2 focus:ring-gold-300/50 focus:border-gold-400 transition-all outline-none"
                                aria-expanded={showEquipmentDrop}
                                aria-controls="equipment-add-listbox"
                                autoComplete="off"
                              />
                              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                            </div>
                            {showEquipmentDrop && (
                              <div
                                id="equipment-add-listbox"
                                role="listbox"
                                className="absolute top-full left-0 right-0 z-20 mt-1 bg-white rounded-lg border border-slate-200 shadow-modal max-h-56 overflow-y-auto"
                              >
                              {equipmentAddSuggestions.length === 0 ? (
                                <p className="px-4 py-3 text-sm text-slate-500">No equipment matches your search.</p>
                              ) : (
                                equipmentAddSuggestions.map(eq => {
                                  const rentStock = stockForLine(eq.equipmentId, 'RENT');
                                  const saleStock = stockForLine(eq.equipmentId, 'SALE');
                                  const rentQty = addOnQty[addonLineKey(eq.equipmentId, 'RENT')] || 0;
                                  const saleQty = addOnQty[addonLineKey(eq.equipmentId, 'SALE')] || 0;
                                  const canRent = eq.rentEnabled !== false && rentQty < rentStock;
                                  const canSale = Boolean(eq.saleEnabled) && saleQty < saleStock;
                                  return (
                                    <div
                                      key={eq.equipmentId}
                                      role="option"
                                      className="flex items-center justify-between gap-3 px-3 py-2 border-b border-slate-50 last:border-0"
                                    >
                                      <div className="min-w-0 flex items-center gap-2">
                                        <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center flex-shrink-0">
                                          <Package className="w-4 h-4" />
                                        </div>
                                        <div className="min-w-0">
                                          <div className="text-sm font-medium text-navy-900 truncate">{eq.name}</div>
                                          <div className="text-xs text-slate-500">
                                            {eq.rentEnabled !== false && `${formatCurrency(eq.sessionRate)}/session · ${rentStock} rent`}
                                            {eq.saleEnabled && ` · ${formatCurrency(eq.salePackPrice ?? 0)}/pack of ${eq.salePackSize ?? 1} · ${saleStock} packs`}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1 flex-shrink-0">
                                        {eq.rentEnabled !== false && (
                                          <button
                                            type="button"
                                            disabled={!canRent}
                                            onMouseDown={e => e.preventDefault()}
                                            onClick={() => {
                                              if (!canRent) return;
                                              updateQty(eq.equipmentId, 'RENT', 1);
                                              setEquipmentSearch('');
                                              setShowEquipmentDrop(false);
                                            }}
                                            className="inline-flex items-center rounded-lg bg-gold-100 text-navy-900 px-2 py-1.5 text-xs font-semibold hover:bg-gold-200 disabled:opacity-40"
                                          >
                                            {t('rent')}
                                          </button>
                                        )}
                                        {eq.saleEnabled && (
                                          <button
                                            type="button"
                                            disabled={!canSale}
                                            onMouseDown={e => e.preventDefault()}
                                            onClick={() => {
                                              if (!canSale) return;
                                              updateQty(eq.equipmentId, 'SALE', 1);
                                              setEquipmentSearch('');
                                              setShowEquipmentDrop(false);
                                            }}
                                            className="inline-flex items-center rounded-lg bg-navy-100 text-navy-900 px-2 py-1.5 text-xs font-semibold hover:bg-navy-200 disabled:opacity-40"
                                          >
                                            {t('buy')}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                          </div>
                        </div>

                        {addedEquipmentLines.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">In this booking</p>
                            <div className="flex flex-col gap-2">
                              {addedEquipmentLines.map(({ eq, qty, fulfillmentType, key }) => (
                                <div
                                  key={key}
                                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-gold-200/80 bg-gold-50/40"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-gold-600 flex-shrink-0">
                                      <Package className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="text-sm font-semibold text-navy-900 truncate">{eq.name}</div>
                                      <div className="text-xs text-slate-500">
                                        {fulfillmentType === 'SALE'
                                          ? `${formatCurrency(eq.salePackPrice ?? 0)} / pack of ${eq.salePackSize ?? 1}`
                                          : `${formatCurrency(eq.sessionRate)} / session`}
                                        <span className="text-slate-400"> · </span>
                                        <span className="font-medium text-slate-600 tabular-nums">
                                          {stockForLine(eq.equipmentId, fulfillmentType)} available
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 flex-shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => updateQty(eq.equipmentId, fulfillmentType, -1)}
                                      className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors"
                                      aria-label="Decrease quantity"
                                    >
                                      <Minus className="w-3.5 h-3.5" />
                                    </button>
                                    <span className="text-sm font-bold w-6 text-center text-navy-900 tabular-nums">{qty}</span>
                                    <button
                                      type="button"
                                      onClick={() => updateQty(eq.equipmentId, fulfillmentType, 1)}
                                      disabled={qty >= stockForLine(eq.equipmentId, fulfillmentType)}
                                      className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                      aria-label="Increase quantity"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
              </div>
            </div>
                        )}
                      </>
                    )}
          </div>

                  {/* Admin discount (create only) */}
                  {!editBooking && (
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        {t('discountLabel')}
                      </label>
                      <select
                        value={form.adminDiscountPercent}
                        onChange={e => setForm(p => ({ ...p, adminDiscountPercent: e.target.value }))}
                        className="block w-full h-10 px-3 border border-slate-200 rounded-lg bg-white text-sm text-navy-900 focus:ring-2 focus:ring-gold-300/50 focus:border-gold-400 outline-none"
                      >
                        <option value="">{t('discountNone')}</option>
                        {DISCOUNT_PERCENT_OPTIONS.map((pct) => (
                          <option key={pct} value={String(pct)}>
                            {t('discountPercent', { percent: pct })}
                          </option>
                        ))}
                      </select>
                      <p className="text-xs text-slate-400">{t('discountHint')}</p>
                    </div>
                  )}

                  {/* Notes */}
              <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Internal Notes <span className="normal-case font-normal">(Optional)</span>
                    </label>
                    <textarea
                      value={form.notes}
                      onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                      rows={3}
                      placeholder="Add any special requirements or notes for staff..."
                      className="block w-full p-3 border border-slate-200 rounded-lg bg-white text-slate-800 text-sm placeholder:text-slate-400 focus:ring-2 focus:ring-gold-300/50 focus:border-gold-400 transition-all resize-none outline-none"
                    />
                  </div>
                </div>

                {/* ── Right: Summary & Status ── */}
                <div className="w-full lg:w-80 flex-shrink-0 bg-white p-8 flex flex-col gap-6">

                  {/* Status toggles — edit only; create always cash on arrival */}
                  {editBooking ? (
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Booking Status</h3>

                    {/* Confirmed toggle */}
                    <div className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-slate-50">
                      <div className="flex items-center gap-2.5 text-slate-700">
                        <CheckCircle className="w-4.5 h-4.5 text-slate-400" />
                        <span className="text-sm font-medium">Confirmed</span>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={form.status === 'Confirmed'}
                          onChange={e => setForm(p => ({ ...p, status: e.target.checked ? 'Confirmed' : 'Completed' }))}
                        />
                        <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:bg-navy-800 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:border-slate-300 after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-full peer-checked:after:border-white" />
                      </label>
                    </div>

                    {/* Payment Received toggle */}
                    <div className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-slate-50">
                      <div className="flex items-center gap-2.5 text-slate-700">
                        <CreditCard className="w-4.5 h-4.5 text-slate-400" />
                        <span className="text-sm font-medium">Payment Received</span>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={form.paymentStatus === 'Confirmed'}
                          onChange={e => setForm(p => ({ ...p, paymentStatus: e.target.checked ? 'Confirmed' : 'Pending' }))}
                        />
                        <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:bg-gold-500 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:border-slate-300 after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-full peer-checked:after:border-white" />
                      </label>
                    </div>
                  </div>
                  ) : (
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('paymentMethodLabel')}</h3>
                    <div className="p-3 rounded-lg border border-gold-100 bg-gold-50/60 flex items-start gap-2.5">
                      <CreditCard className="w-4 h-4 text-gold-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-navy-900">{t('cashOnArrival')}</p>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{t('cashOnArrivalHint')}</p>
                      </div>
                    </div>
                  </div>
                  )}

                  <hr className="border-slate-100" />

                  {/* Order summary */}
                  <div className="space-y-3 flex-1">
                    <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Summary</h3>

                    <div className="space-y-2.5">
                      {form.courtId ? (
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-slate-500 truncate">
                            {form.courtName} · {formatTime12h(form.startTime)}–{formatTime12h(computeEndTime(form.startTime, form.duration))} ({form.duration}&nbsp;min)
                          </span>
                          <span className="text-navy-900 font-semibold">{formatCurrency(priceCalc.courtPrice)}</span>
                        </div>
                      ) : (
                        <div className="text-sm text-slate-400 italic">Select a court to see pricing</div>
                      )}

                      {Object.entries(addOnQty).filter(([, q]) => q > 0).map(([key, qty]) => {
                        const { equipmentId, fulfillmentType } = parseAddonLineKey(key);
                        const eq = equipment.find(e => e.equipmentId === equipmentId);
                        if (!eq) return null;
                        const lineAmount = addonLineAmount(equipmentId, qty, form.duration, equipment, fulfillmentType);
                        return (
                          <div key={key} className="flex justify-between items-center text-sm">
                            <span className="text-slate-500">{qty}× {eq.name} ({fulfillmentType === 'SALE' ? t('buy') : t('rent')})</span>
                            <span className="text-navy-900 font-semibold">{formatCurrency(lineAmount)}</span>
                          </div>
                        );
                      })}

                      {displayDiscount > 0 && (
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-emerald-700">
                            {t('discountLine')}
                            {form.adminDiscountPercent ? ` (${form.adminDiscountPercent}%)` : ''}
                          </span>
                          <span className="text-emerald-700 font-semibold">−{formatCurrency(displayDiscount)}</span>
                        </div>
                      )}

                      <div className="flex justify-between items-center text-sm pt-2 border-t border-slate-100">
                        <span className="text-slate-500">Subtotal</span>
                        <span className="text-navy-900 font-semibold">{formatCurrency(priceCalc.subtotal)}</span>
                      </div>

                    </div>

                    <div className="pt-3 border-t border-slate-200 flex justify-between items-center">
                      <span className="text-sm font-semibold text-navy-900">
                        {!editBooking
                          ? (finalTotal === 0 ? t('amountFree') : t('totalDueCash'))
                          : (form.paymentStatus === 'Confirmed' ? 'Amount Paid' : 'Total Due')}
                      </span>
                      <span className="font-display text-2xl font-bold text-navy-900">{formatCurrency(finalTotal)}</span>
                    </div>
                  </div>

                  {/* Info note */}
                  {!editBooking ? (
                    <div className="p-3.5 bg-gold-50 rounded-lg border border-gold-100 flex items-start gap-3">
                      <Info className="w-4 h-4 text-gold-500 mt-0.5 flex-shrink-0" />
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {finalTotal === 0 ? t('createFreeHint') : t('createCashHint')}
                      </p>
                    </div>
                  ) : form.paymentStatus !== 'Confirmed' ? (
                    <div className="p-3.5 bg-gold-50 rounded-lg border border-gold-100 flex items-start gap-3">
                      <Info className="w-4 h-4 text-gold-500 mt-0.5 flex-shrink-0" />
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Payment is not confirmed. You can send a payment link to the member or collect payment at the front desk.
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {/* ── Footer ── */}
            <div className="flex items-center justify-end gap-3 px-8 py-5 border-t border-slate-200/70 bg-white z-10 flex-shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-6 py-2.5 rounded-lg text-sm font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || (hasCompleteQuoteSelection && Boolean(quoteError))}
                className="px-6 py-2.5 rounded-lg text-sm font-semibold bg-gold-400 text-navy-900 hover:bg-gold-300 active:bg-gold-500 transition-colors shadow-sm flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {saving ? (
                  <>
                    <span className="w-4 h-4 border-2 border-navy-800/30 border-t-navy-800 rounded-full animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    {editBooking ? 'Save Changes' : 'Save Booking'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal
        isOpen={!!cancelConfirm}
        onClose={() => { if (!cancelling) { setCancelConfirm(null); setCancelReason(''); } }}
        title="Cancel booking"
        subtitle={cancelConfirm ? `${cancelConfirm.bookingId} — ${cancelConfirm.memberName}` : undefined}
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="outline" onClick={() => { setCancelConfirm(null); setCancelReason(''); }} disabled={cancelling}>
              Close
            </Button>
            <Button variant="danger" onClick={handleCancel} loading={cancelling} disabled={cancelReason.trim().length < 3}>
              Cancel booking
            </Button>
          </div>
        }
      >
        <p className="text-sm text-slate-600 mb-4">
          This will cancel the reservation and notify the customer. A cancellation reason is required.
        </p>
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
          Cancellation reason <span className="text-red-500">*</span>
        </label>
        <textarea
          className="w-full min-h-[100px] rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-800/20"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="e.g. Customer requested reschedule, court maintenance..."
          disabled={cancelling}
        />
      </Modal>

      {/* Booking Detail Drawer */}
      <Drawer
        isOpen={!!drawerBooking}
        onClose={() => setDrawerBooking(null)}
        title="Booking Details"
        subtitle={drawerBooking?.bookingId}
        footer={
          drawerBooking && drawerBooking.status !== 'Cancelled' ? (
            <>
              <Button variant="outline" size="sm" icon={<Edit className="w-4 h-4" />} onClick={() => { setDrawerBooking(null); openEdit(drawerBooking); }}>Edit</Button>
              <Button variant="danger" size="sm" icon={<X className="w-4 h-4" />} onClick={() => { setDrawerBooking(null); setCancelReason(''); setCancelConfirm(drawerBooking); }}>Cancel Booking</Button>
            </>
          ) : undefined
        }
      >
        {drawerBooking && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'User', value: drawerBooking.memberName },
                { label: 'Court', value: drawerBooking.courtName },
                { label: 'Date', value: formatDate(drawerBooking.date) },
                { label: 'Time', value: `${formatTime12h(drawerBooking.startTime)}–${formatTime12h(drawerBooking.endTime)}` },
                { label: 'Duration', value: formatDuration(drawerBooking.duration) },
                { label: 'Total Amount', value: formatCurrency(drawerBooking.totalAmount) },
                ...(drawerBooking.discountAmount && drawerBooking.discountAmount > 0
                  ? [{ label: t('discountLine'), value: `−${formatCurrency(drawerBooking.discountAmount)}` }]
                  : []),
                ...(drawerBooking.paymentMethod
                  ? [{
                      label: t('paymentMethodLabel'),
                      value: drawerBooking.paymentMethod === 'CASH_ON_ARRIVAL'
                        ? t('cashOnArrival')
                        : drawerBooking.paymentMethod,
                    }]
                  : []),
                {
                  label: 'Privacy curtains',
                  value: drawerBooking.privacyCurtainsRequested ? 'Requested' : 'No',
                },
              ].map(s => (
                <div key={s.label} className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-400 mb-0.5">{s.label}</p>
                  <p className="text-sm font-semibold text-navy-800">{s.value}</p>
                </div>
              ))}
            </div>
            <div className="flex gap-4">
              <div>
                <p className="text-xs text-slate-400 mb-1">Booking Status</p>
                {getEffectiveBookingStatus(drawerBooking) === 'Failed'
                  ? <Badge label="Failed" className="bg-red-100 text-red-700" />
                  : <BookingStatusBadge status={drawerBooking.status} />
                }
              </div>
              <div>
                <p className="text-xs text-slate-400 mb-1">Payment Status</p>
                <PaymentStatusBadge status={drawerBooking.paymentStatus} />
              </div>
            </div>
            <BookingAddonDetails lines={drawerBooking.addonLines ?? []} />
            {drawerBooking.cancelReason ? (
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Cancellation reason</p>
                <p className="text-sm text-slate-600">{drawerBooking.cancelReason}</p>
              </div>
            ) : null}
            {drawerBooking.notes && (
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Notes</p>
                <p className="text-sm text-slate-600">{drawerBooking.notes}</p>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
};
