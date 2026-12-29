import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Eye, Pencil as Edit, Trash2, Tag, Download } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/ui/Button';
import { StatCard } from '../../components/ui/Card';
import { SearchAndFilterBar } from '../../components/ui/SearchAndFilterBar';
import { DataTable } from '../../components/ui/DataTable';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { Drawer } from '../../components/ui/Drawer';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { formatDate, formatTime12h } from '../../utils/formatters';
import {
  clampToDateRange,
  minFromDateKey,
  todayDateKey,
  weekdayFromDateKey,
  weekdaysInDateRange
} from '../../utils/offerDateWindow';
import type { Offer, OfferDiscountType, OfferStatus, WeekdayKey } from '../../types';
import { adminApi } from '../../api/client';

const STATUSES: OfferStatus[] = ['Active', 'Inactive'];
const DISCOUNT_TYPES: OfferDiscountType[] = ['Percentage', 'Flat'];
const WEEKDAYS: WeekdayKey[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseTimeMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return (Number.isNaN(hours) ? 0 : hours) * 60 + (Number.isNaN(minutes) ? 0 : minutes);
}

function nextTimeAfter(startTime: string, options: { value: string }[]): string | null {
  const startMins = parseTimeMinutes(startTime);
  const next = options.find((opt) => parseTimeMinutes(opt.value) > startMins);
  return next?.value ?? null;
}

function mapOfferApiRow(row: unknown): Offer {
  const r = row as Record<string, unknown>;
  return {
    offerId: String(r.id ?? ''),
    title: String(r.title ?? ''),
    description: r.description != null && String(r.description).trim() !== '' ? String(r.description) : undefined,
    discountType: r.discountType === 'FLAT' ? 'Flat' : 'Percentage',
    discountValue: r.discountType === 'FLAT'
      ? Number(r.discountValueMinor ?? 0) / 100
      : Number(r.discountPercentBps ?? 0) / 100,
    activeFromDate: String(r.activeFromDate ?? '').slice(0, 10),
    activeToDate: String(r.activeToDate ?? '').slice(0, 10),
    daysOfWeek: Array.isArray(r.daysOfWeek) ? (r.daysOfWeek as WeekdayKey[]) : [],
    timeWindows: Array.isArray(r.timeWindows) ? (r.timeWindows as Offer['timeWindows']) : [],
    courtIds: Array.isArray(r.courts)
      ? (r.courts as Record<string, unknown>[]).map((c) => String(c.courtId ?? ''))
      : [],
    status: r.status === 'ACTIVE' ? 'Active' : 'Inactive',
    priority: Number(r.priority ?? 1)
  };
}

const buildEmptyForm = (todayKey: string) => {
  const todayWeekday = weekdayFromDateKey(todayKey);
  return {
    title: '',
    description: '',
    discountType: 'Percentage' as OfferDiscountType,
    discountValue: 10,
    activeFromDate: todayKey,
    activeToDate: todayKey,
    daysOfWeek: [todayWeekday] as WeekdayKey[],
    startTime: '10:00',
    endTime: '16:00',
    courtIds: [] as string[],
    status: 'Active' as OfferStatus,
    priority: 1,
  };
};

export const OffersPage: React.FC = () => {
  const { t } = useTranslation(['offers', 'common', 'nav']);

  const { offers, setOffers, courts, settings, refreshOffers } = useAppData();
  const { showToast } = useToast();
  const todayKey = useMemo(
    () => todayDateKey(settings.timezone),
    [settings.timezone]
  );
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editOffer, setEditOffer] = useState<Offer | null>(null);
  const [drawerOffer, setDrawerOffer] = useState<Offer | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<Offer | null>(null);
  const [form, setForm] = useState(() => buildEmptyForm(todayDateKey()));
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const allowedWeekdays = useMemo(
    () => weekdaysInDateRange(form.activeFromDate, form.activeToDate),
    [form.activeFromDate, form.activeToDate]
  );

  const fromDateMin = useMemo(
    () => minFromDateKey(todayKey, form.activeFromDate, !!editOffer),
    [todayKey, form.activeFromDate, editOffer]
  );

  const stats = useMemo(() => ({
    total: offers.length,
    active: offers.filter(o => o.status === 'Active').length,
    pct: offers.filter(o => o.discountType === 'Percentage').length,
    flat: offers.filter(o => o.discountType === 'Flat').length,
  }), [offers]);

  const filtered = useMemo(() => offers.filter(o => {
    const q = search.toLowerCase();
    if (q && !o.title.toLowerCase().includes(q) && !o.offerId.toLowerCase().includes(q)) return false;
    if (filterStatus && o.status !== filterStatus) return false;
    return true;
  }), [offers, search, filterStatus]);

  const timeOptions = useMemo(() => {
    const options: { value: string; label: string }[] = [];
    for (let mins = 0; mins < 24 * 60; mins += 30) {
      const h = String(Math.floor(mins / 60)).padStart(2, '0');
      const m = String(mins % 60).padStart(2, '0');
      const value = `${h}:${m}`;
      options.push({ value, label: formatTime12h(value) });
    }
    return options;
  }, []);

  const endTimeOptions = useMemo(() => {
    const startMins = parseTimeMinutes(form.startTime);
    return timeOptions.filter((opt) => parseTimeMinutes(opt.value) > startMins);
  }, [timeOptions, form.startTime]);

  const openAdd = () => {
    setEditOffer(null);
    setForm(buildEmptyForm(todayKey));
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (o: Offer) => {
    setEditOffer(o);
    const daysOfWeek = clampToDateRange(o.activeFromDate, o.activeToDate, [...o.daysOfWeek]);
    setForm({
      title: o.title,
      description: o.description ?? '',
      discountType: o.discountType,
      discountValue: o.discountValue,
      activeFromDate: o.activeFromDate,
      activeToDate: o.activeToDate,
      daysOfWeek,
      startTime: o.timeWindows[0]?.startTime || '06:00',
      endTime: o.timeWindows[0]?.endTime || '10:00',
      courtIds: [...o.courtIds],
      status: o.status,
      priority: o.priority,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const handleFromDateChange = (activeFromDate: string) => {
    setForm((p) => {
      const activeToDate = p.activeToDate < activeFromDate ? activeFromDate : p.activeToDate;
      const daysOfWeek = clampToDateRange(activeFromDate, activeToDate, p.daysOfWeek);
      return { ...p, activeFromDate, activeToDate, daysOfWeek };
    });
  };

  const handleToDateChange = (activeToDate: string) => {
    setForm((p) => ({
      ...p,
      activeToDate,
      daysOfWeek: clampToDateRange(p.activeFromDate, activeToDate, p.daysOfWeek),
    }));
  };

  const handleStartTimeChange = (startTime: string) => {
    setForm((p) => {
      const endTime =
        parseTimeMinutes(p.endTime) > parseTimeMinutes(startTime)
          ? p.endTime
          : nextTimeAfter(startTime, timeOptions) ?? p.endTime;
      return { ...p, startTime, endTime };
    });
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.title.trim()) errs.title = 'Title is required.';
    if (form.discountValue <= 0) errs.discountValue = 'Discount must be greater than 0.';
    if (form.discountType === 'Percentage' && form.discountValue < 1) {
      errs.discountValue = 'Enter a percentage between 1 and 100.';
    }
    if (form.discountType === 'Percentage' && form.discountValue > 100) errs.discountValue = 'Percentage cannot exceed 100.';
    if (!editOffer && form.activeFromDate < todayKey) {
      errs.activeFromDate = 'From date cannot be before today.';
    }
    if (form.activeFromDate > form.activeToDate) {
      errs.activeFromDate = 'From date must be on/before to date.';
      errs.activeToDate = 'To date must be on/after from date.';
    }
    if (parseTimeMinutes(form.endTime) <= parseTimeMinutes(form.startTime)) {
      errs.endTime = 'End time must be after start time.';
    }
    if (form.daysOfWeek.length === 0) {
      errs.daysOfWeek = 'Select at least one day that falls within the date range.';
    } else if (form.daysOfWeek.some((day) => !allowedWeekdays.has(day))) {
      errs.daysOfWeek = 'Selected days must occur between From and To dates.';
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const save = async () => {
    if (!validate()) return;
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      discountType: form.discountType === 'Flat' ? 'FLAT' : 'PERCENTAGE',
      discountValue: form.discountValue,
      activeFromDate: form.activeFromDate,
      activeToDate: form.activeToDate,
      daysOfWeek: [...form.daysOfWeek],
      timeWindows: [{ startTime: form.startTime, endTime: form.endTime }],
      courtIds: [...form.courtIds],
      status: form.status === 'Active' ? 'ACTIVE' : 'INACTIVE',
      priority: form.priority,
    };
    try {
      if (editOffer) {
        await adminApi.updateOffer(editOffer.offerId, payload);
      } else {
        await adminApi.createOffer(payload);
      }
      await refreshOffers();
      showToast({ type: 'success', title: editOffer ? 'Offer updated' : 'Offer created' });
      setModalOpen(false);
    } catch (error: unknown) {
      const message =
        error instanceof Error && error.message !== 'API error (400)'
          ? error.message
          : 'Check required fields, date range, and time window.';
      showToast({ type: 'error', title: 'Unable to save offer', message });
    }
  };

  const remove = async () => {
    if (!deleteConfirm) return;
    try {
      await adminApi.deleteOffer(deleteConfirm.offerId);
      setOffers(prev => prev.filter(o => o.offerId !== deleteConfirm.offerId));
      setDeleteConfirm(null);
      showToast({ type: 'success', title: 'Offer removed' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to remove offer', message });
    }
  };

  const exportCsv = () => {
    const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Offer ID', 'Title', 'Type', 'Value', 'Status'], ...filtered.map(o => [o.offerId, o.title, o.discountType, o.discountValue, o.status])];
    const csv = rows.map(r => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `offers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const columns = [
    { key: 'offerId', header: 'ID', render: (v: unknown) => <span className="font-mono text-xs text-slate-400">{v as string}</span> },
    { key: 'title', header: 'Offer', render: (v: unknown) => <span className="font-medium">{v as string}</span>, sortable: true },
    { key: 'discountType', header: 'Type', render: (v: unknown) => <Badge label={v as string} className="bg-blue-100 text-blue-700" /> },
    { key: 'discountValue', header: 'Discount', render: (v: unknown, row: Offer) => <span>{row.discountType === 'Percentage' ? `${v}%` : `BHD ${Number(v).toFixed(2)}`}</span> },
    { key: 'status', header: 'Status', render: (v: unknown) => <Badge label={v as string} className={v === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'} /> },
    { key: 'activeFromDate', header: 'Window', render: (_v: unknown, row: Offer) => <span>{formatDate(row.activeFromDate)} - {formatDate(row.activeToDate)}</span> },
    { key: 'actions', header: 'Actions', render: (_v: unknown, row: Offer) => <div className="flex gap-1" onClick={e => e.stopPropagation()}><button className="p-1.5 rounded hover:bg-slate-100" onClick={() => setDrawerOffer(row)}><Eye className="w-3.5 h-3.5" /></button><button className="p-1.5 rounded hover:bg-slate-100" onClick={() => openEdit(row)}><Edit className="w-3.5 h-3.5" /></button><button className="p-1.5 rounded hover:bg-red-50 text-red-600" onClick={() => setDeleteConfirm(row)}><Trash2 className="w-3.5 h-3.5" /></button></div> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-700">Offer Management</p>
          <h1 className="text-2xl font-bold text-navy-900">Offers</h1>
        </div>
        <Button variant="gold" size="sm" icon={<Plus className="w-4 h-4" />} onClick={openAdd}>Add Offer</Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Offers" value={stats.total} icon={<Tag className="w-5 h-5 text-navy-700" />} iconBg="bg-navy-100" />
        <StatCard title="Active Offers" value={stats.active} icon={<Tag className="w-5 h-5 text-emerald-600" />} iconBg="bg-emerald-100" />
        <StatCard title="Percentage" value={stats.pct} icon={<Tag className="w-5 h-5 text-blue-600" />} iconBg="bg-blue-100" />
        <StatCard title="Flat" value={stats.flat} icon={<Tag className="w-5 h-5 text-amber-600" />} iconBg="bg-amber-100" />
      </div>

      <div className="bg-white rounded-xl border border-slate-100 shadow-card">
        <div className="p-4 border-b border-slate-100">
          <SearchAndFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search offers by title or ID..."
            filters={[{ key: 'status', label: 'All Statuses', options: STATUSES.map(s => ({ value: s, label: s })), value: filterStatus, onChange: setFilterStatus }]}
            rightContent={<button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"><Download className="w-3.5 h-3.5" />Export</button>}
          />
        </div>
        {filtered.length === 0 ? <EmptyState title="No offers found" action={{ label: 'Add Offer', onClick: openAdd, icon: <Plus className="w-4 h-4" /> }} /> : <DataTable columns={columns as never} data={filtered as never} keyField="offerId" onRowClick={row => setDrawerOffer(row as unknown as Offer)} />}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editOffer ? 'Edit Offer' : 'Add Offer'} size="lg" footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button onClick={save}>{editOffer ? 'Save Changes' : 'Create Offer'}</Button></>}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Title *" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} error={formErrors.title} placeholder="Offer title" />
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-slate-700">Status</label>
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
              {STATUSES.map(s => {
                const active = form.status === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setForm(p => ({ ...p, status: s }))}
                    className={`h-8 px-4 rounded-md text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white border border-slate-200 text-navy-900 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="md:col-span-2">
            <Textarea
              label="Description"
              value={form.description}
              onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
              placeholder="Optional internal or display description"
              rows={3}
            />
          </div>
          <Select label="Discount Type" value={form.discountType} onChange={e => setForm(p => ({ ...p, discountType: e.target.value as OfferDiscountType }))} options={DISCOUNT_TYPES.map(t => ({ value: t, label: t }))} />
          <Input
            label={form.discountType === 'Percentage' ? 'Discount Percentage *' : 'Discount Amount (BHD) *'}
            type="number"
            min={0}
            max={form.discountType === 'Percentage' ? 100 : undefined}
            step={form.discountType === 'Percentage' ? 1 : 0.001}
            value={String(form.discountValue)}
            onChange={e => setForm(p => ({ ...p, discountValue: Number(e.target.value) || 0 }))}
            error={formErrors.discountValue}
            placeholder={form.discountType === 'Percentage' ? 'e.g. 20' : 'e.g. 3.000'}
            hint={
              form.discountType === 'Percentage'
                ? 'Applies to court hire only (not add-ons). Enter 1–100.'
                : 'Flat discount on court hire only (not add-ons), in BHD.'
            }
          />
          <Input
            label="From Date"
            type="date"
            value={form.activeFromDate}
            min={fromDateMin}
            onChange={e => handleFromDateChange(e.target.value)}
            error={formErrors.activeFromDate}
            hint="Today or any future date. To date will move forward if needed."
          />
          <Input
            label="To Date"
            type="date"
            value={form.activeToDate}
            min={form.activeFromDate || fromDateMin}
            onChange={e => handleToDateChange(e.target.value)}
            error={formErrors.activeToDate}
            hint="Must be on or after the from date."
          />
          <Input
            label="Priority"
            type="number"
            min={1}
            value={String(form.priority)}
            onChange={e => setForm(p => ({ ...p, priority: Math.max(1, Number(e.target.value) || 1) }))}
            hint="When several offers match, the highest priority wins during booking."
          />
          <div className="hidden md:block" aria-hidden />
          <Select
            label="Start Time"
            value={form.startTime}
            onChange={e => handleStartTimeChange(e.target.value)}
            options={timeOptions}
          />
          <Select
            label="End Time"
            value={form.endTime}
            onChange={e => setForm(p => ({ ...p, endTime: e.target.value }))}
            options={endTimeOptions}
            error={formErrors.endTime}
            hint="Must be after start time. Slot starts from Start up to (not including) End qualify."
          />
        </div>
        <div className="mt-4">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Days of Week</p>
          <p className="text-[11px] text-slate-400 mb-2">
            Only weekdays that occur between From and To dates can be selected.
          </p>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map(day => {
              const active = form.daysOfWeek.includes(day);
              const selectable = allowedWeekdays.has(day);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={!selectable}
                  aria-disabled={!selectable}
                  title={selectable ? undefined : 'Not in selected date range'}
                  onClick={() => {
                    if (!selectable) return;
                    setForm(p => ({
                      ...p,
                      daysOfWeek: active
                        ? p.daysOfWeek.filter(d => d !== day)
                        : [...p.daysOfWeek, day],
                    }));
                  }}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                    !selectable
                      ? 'cursor-not-allowed opacity-50 bg-slate-50 text-slate-400 border-slate-100'
                      : active
                        ? 'bg-navy-900 text-white border-navy-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
          {formErrors.daysOfWeek && <p className="text-xs text-red-500 mt-2">{formErrors.daysOfWeek}</p>}
        </div>
        <div className="mt-4">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Courts</p>
          <p className="text-[11px] text-slate-400 mb-2">None selected = offer applies to all courts.</p>
          <div className="flex flex-wrap gap-2">
            {courts.map(c => {
              const active = form.courtIds.includes(c.courtId);
              return (
                <button
                  key={c.courtId}
                  type="button"
                  onClick={() => setForm(p => ({
                    ...p,
                    courtIds: active ? p.courtIds.filter(id => id !== c.courtId) : [...p.courtIds, c.courtId]
                  }))}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                    active ? 'bg-navy-900 text-white border-navy-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>
      </Modal>

      <Drawer isOpen={!!drawerOffer} onClose={() => setDrawerOffer(null)} title={drawerOffer?.title || 'Offer'}>
        {drawerOffer && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-lg p-3"><p className="text-xs text-slate-500 uppercase">Offer ID</p><p className="font-semibold">{drawerOffer.offerId}</p></div>
              <div className="bg-slate-50 rounded-lg p-3"><p className="text-xs text-slate-500 uppercase">Status</p><p className="font-semibold">{drawerOffer.status}</p></div>
              <div className="bg-slate-50 rounded-lg p-3"><p className="text-xs text-slate-500 uppercase">Discount</p><p className="font-semibold">{drawerOffer.discountType === 'Percentage' ? `${drawerOffer.discountValue}%` : `BHD ${drawerOffer.discountValue.toFixed(2)}`}</p></div>
              <div className="bg-slate-50 rounded-lg p-3"><p className="text-xs text-slate-500 uppercase">Priority</p><p className="font-semibold">{drawerOffer.priority}</p></div>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-500 uppercase">Date range</p>
              <p className="font-semibold">
                {formatDate(drawerOffer.activeFromDate)} – {formatDate(drawerOffer.activeToDate)}
              </p>
            </div>
            {drawerOffer.description ? (
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-500 uppercase">Description</p>
                <p className="font-medium text-navy-800 leading-relaxed">{drawerOffer.description}</p>
              </div>
            ) : null}
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-500 uppercase mb-1">Days</p>
              <p className="font-semibold">{drawerOffer.daysOfWeek.join(', ') || '—'}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-500 uppercase mb-1">Time windows</p>
              {drawerOffer.timeWindows.length === 0 ? (
                <p className="font-semibold">—</p>
              ) : (
                <ul className="space-y-1">
                  {drawerOffer.timeWindows.map((w, i) => (
                    <li key={i} className="font-semibold">
                      {formatTime12h(w.startTime)} – {formatTime12h(w.endTime)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-500 uppercase">Courts</p>
              <p className="font-semibold">
                {drawerOffer.courtIds.length === 0
                  ? 'All Courts'
                  : drawerOffer.courtIds
                    .map(id => courts.find(c => c.courtId === id)?.name || id)
                    .join(', ')}
              </p>
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog isOpen={!!deleteConfirm} onClose={() => setDeleteConfirm(null)} onConfirm={remove} title="Delete Offer" message={`Delete ${deleteConfirm?.title || 'this offer'}?`} confirmLabel="Delete" danger />
    </div>
  );
};
