import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Clock, Pencil as Edit, Trash2, Eye, Trophy, X, Image as ImageIcon, Star, LayoutGrid, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/ui/Button';
import { SearchAndFilterBar } from '../../components/ui/SearchAndFilterBar';
import { CourtStatusBadge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/Modal';
import { Drawer } from '../../components/ui/Drawer';
import { EmptyState } from '../../components/ui/EmptyState';
import type { Court, CourtStatus, CourtSlot, IndoorOutdoor } from '../../types';
import { adminApi } from '../../api/client';
import {
  ALLOWED_IMAGE_ACCEPT,
  validateImageFile,
} from '../../utils/fileUpload';

function parseFileIdFromContentUrl(value: string): string | null {
  const match = value.match(/\/files\/([^/]+)\/content$/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

/* ── Court image carousel ───────────────────────────────────────────────── */
const CourtImageCarousel: React.FC<{ images: string[]; courtName: string }> = ({ images, courtName }) => {
  const [idx, setIdx] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startTimer = () => {
    if (images.length <= 1) return;
    timerRef.current = setInterval(() => setIdx(i => (i + 1) % images.length), 3500);
  };
  const stopTimer = () => { if (timerRef.current) clearInterval(timerRef.current); };

  useEffect(() => {
    setIdx(0);
    startTimer();
    return stopTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images]);

  const prev = () => { stopTimer(); setIdx(i => (i - 1 + images.length) % images.length); startTimer(); };
  const next = () => { stopTimer(); setIdx(i => (i + 1) % images.length); startTimer(); };

  if (images.length === 0) {
    return (
      <div className="w-full h-48 bg-slate-100 flex items-center justify-center rounded-xl mb-5">
        <Trophy className="w-12 h-12 text-slate-300" />
      </div>
    );
  }

  return (
    <div className="relative w-full h-52 rounded-xl overflow-hidden mb-5 group">
      {/* Images */}
      {images.map((src, i) => (
        <img
          key={i}
          src={src}
          alt={`${courtName} ${i + 1}`}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${i === idx ? 'opacity-100' : 'opacity-0'}`}
        />
      ))}

      {/* Dark gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />

      {/* Nav buttons — only if multiple images */}
      {images.length > 1 && (
        <>
          <button
            onClick={prev}
            className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={next}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {/* Dot indicators */}
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
            {images.map((_, i) => (
              <button
                key={i}
                onClick={() => { stopTimer(); setIdx(i); startTimer(); }}
                className={`rounded-full transition-all ${i === idx ? 'w-5 h-1.5 bg-white' : 'w-1.5 h-1.5 bg-white/50 hover:bg-white/80'}`}
              />
            ))}
          </div>

          {/* Counter badge */}
          <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/40 text-white text-[10px] font-semibold">
            {idx + 1} / {images.length}
          </div>
        </>
      )}
    </div>
  );
};

/* ── Court card image slideshow ─────────────────────────────────────────── */
const CourtCardImage: React.FC<{ images: string[]; courtName: string }> = ({ images, courtName }) => {
  const [idx, setIdx] = useState(0);
  const [hovered, setHovered] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (images.length <= 1) return;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setIdx(i => (i + 1) % images.length), hovered ? 2000 : 5000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [hovered, images]);

  if (images.length === 0) return <div className="w-full h-full bg-slate-200 flex items-center justify-center"><Trophy className="w-8 h-8 text-slate-300" /></div>;

  return (
    <div className="w-full h-full relative overflow-hidden" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      {images.map((src, i) => (
        <img
          key={i}
          src={src}
          alt={courtName}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700"
          style={{ opacity: i === idx ? 1 : 0 }}
        />
      ))}
      {images.length > 1 && (
        <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1">
          {images.map((_, i) => (
            <span
              key={i}
              onClick={e => { e.stopPropagation(); setIdx(i); }}
              className={`block rounded-full transition-all duration-300 cursor-pointer ${i === idx ? 'w-3 h-1.5 bg-white' : 'w-1.5 h-1.5 bg-white/50'}`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

const STATUSES: CourtStatus[] = ['Active', 'Inactive', 'Maintenance'];
const INDOOR_OUTDOOR_OPTIONS: IndoorOutdoor[] = ['Indoor', 'Outdoor', 'Covered'];
const ALL_FACILITIES = ['Lighting', 'Air Conditioning', 'Changing Room', 'Ball Machine', 'Seating Area', 'Water Fountain', 'Private Changing Room', 'Video Analysis', 'Partial Cover'];

interface FormSlot {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
  isBlocked: boolean;
}

interface RateTierForm {
  durationMinutes: number;
  price: number;
}

interface RateBandForm {
  label: string;
  startLocalTime: string;
  endLocalTime: string;
  tiers: RateTierForm[];
}

const DEFAULT_RATE_BANDS: RateBandForm[] = [
  {
    label: 'Day',
    startLocalTime: '10:00',
    endLocalTime: '15:00',
    tiers: [
      { durationMinutes: 60, price: 13 },
      { durationMinutes: 90, price: 17 },
      { durationMinutes: 120, price: 25 }
    ]
  },
  {
    label: 'Evening',
    startLocalTime: '15:00',
    endLocalTime: '00:00',
    tiers: [
      { durationMinutes: 60, price: 16 },
      { durationMinutes: 90, price: 20 },
      { durationMinutes: 120, price: 28 }
    ]
  }
];

const toMinutes = (time24: string): number => {
  const [h, m] = time24.split(':').map(Number);
  return (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m);
};

/** UTC weekday (0–6), aligned with API slot templates. */
const utcDayOfWeekFromDateStr = (dateStr: string): number => {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
};

const timeFromMinutes = (mins: number): string => {
  const normalized = ((mins % (24 * 60)) + (24 * 60)) % (24 * 60);
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const bandEndMinutes = (endLocalTime: string): number => {
  if (endLocalTime === '00:00') return 24 * 60;
  return toMinutes(endLocalTime);
};

const getSlotStartsFromBands = (bands: RateBandForm[]): string[] => {
  const startsSet = new Set<string>();
  for (const band of bands) {
    const bandStart = toMinutes(band.startLocalTime);
    const bandEnd = bandEndMinutes(band.endLocalTime);
    for (let mins = bandStart; mins + 30 <= bandEnd; mins += 30) {
      startsSet.add(timeFromMinutes(mins));
    }
  }
  return [...startsSet].sort((a, b) => toMinutes(a) - toMinutes(b));
};

const bandsOverlapError = (bands: RateBandForm[]): string | null => {
  for (let i = 0; i < bands.length; i += 1) {
    const aStart = toMinutes(bands[i].startLocalTime);
    const aEnd = bandEndMinutes(bands[i].endLocalTime);
    if (aEnd <= aStart && bands[i].endLocalTime !== '00:00') {
      return `Band "${bands[i].label}" has an invalid time range.`;
    }
    if (aEnd - aStart < 30) {
      return `Band "${bands[i].label}" must span at least 30 minutes.`;
    }
    for (let j = i + 1; j < bands.length; j += 1) {
      const bStart = toMinutes(bands[j].startLocalTime);
      const bEnd = bandEndMinutes(bands[j].endLocalTime);
      if (aStart < bEnd && bStart < aEnd) {
        return `Rate bands "${bands[i].label}" and "${bands[j].label}" overlap.`;
      }
    }
  }
  return null;
};

const cloneDefaultRateBands = (): RateBandForm[] =>
  DEFAULT_RATE_BANDS.map(b => ({
    ...b,
    tiers: b.tiers.map(t => ({ ...t }))
  }));

const buildDefaultFormSlots = (
  existing: Array<Pick<FormSlot, 'id' | 'startTime' | 'isBlocked'>> = [],
  bands: RateBandForm[] = DEFAULT_RATE_BANDS,
): FormSlot[] => {
  const byStart = new Map(existing.map(s => [s.startTime, s]));
  const rows: FormSlot[] = [];

  for (const startTime of getSlotStartsFromBands(bands)) {
    const endTime = timeFromMinutes(toMinutes(startTime) + 30);
    const persisted = byStart.get(startTime);
    rows.push({
      id: persisted?.id ?? `slot-${startTime}`,
      label: slotPeriodLabelFromStart(startTime),
      startTime,
      endTime,
      isBlocked: persisted?.isBlocked ?? false,
    });
  }

  return rows;
};

const rebuildFormSlotsFromBands = (bands: RateBandForm[], currentSlots: FormSlot[]): FormSlot[] =>
  buildDefaultFormSlots(
    currentSlots.map(s => ({ id: s.id, startTime: s.startTime, isBlocked: s.isBlocked })),
    bands,
  );

/** HH:mm 24h with minutes forced to :00 or :30 */
function snapTimeToHalfHour(t: string): string {
  if (!t.includes(':')) return t;
  const [hRaw, rest] = t.split(':');
  let h = parseInt(hRaw, 10);
  let m = parseInt(String(rest ?? '').slice(0, 2), 10);
  if (Number.isNaN(h)) h = 0;
  h = Math.min(23, Math.max(0, h));
  if (Number.isNaN(m)) m = 0;
  m = m < 30 ? 0 : 30;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Period name from slot start (band names for display). */
function slotPeriodLabelFromStart(startTime: string): string {
  if (!startTime?.includes(':')) return '';
  const snap = snapTimeToHalfHour(startTime);
  const [hs, ms] = snap.split(':').map(Number);
  const mins = hs * 60 + (Number.isNaN(ms) ? 0 : ms);
  if (mins >= 19 * 60 || mins < 5 * 60) return 'Night';
  if (mins >= 5 * 60 && mins < 8 * 60) return 'Early Morning';
  if (mins >= 8 * 60 && mins < 10 * 60) return 'Morning';
  if (mins >= 10 * 60 && mins < 16 * 60) return 'Afternoon';
  if (mins >= 16 * 60 && mins < 19 * 60) return 'Evening Peak';
  return 'Night';
}


const emptyForm = (): Partial<Court> => ({
  name: '', courtType: 'Padel', indoorOutdoor: 'Indoor',
  baseHourlyPrice: 0, status: 'Active', description: '', facilities: [],
  privacyCurtainsAvailable: false,
});

/* ─── Toggle Switch ─────────────────────────────────────────────────────── */
const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({ checked, onChange }) => (
  <label className="relative inline-flex items-center cursor-pointer">
    <input type="checkbox" className="sr-only peer" checked={checked} onChange={e => onChange(e.target.checked)} />
    <div className="w-11 h-6 bg-slate-200 rounded-full peer
      peer-checked:after:translate-x-full peer-checked:after:border-white
      after:content-[''] after:absolute after:top-[2px] after:left-[2px]
      after:bg-white after:border after:border-slate-300 after:rounded-full
      after:h-5 after:w-5 after:transition-all peer-checked:bg-gold-500 transition-colors" />
  </label>
);

/* ─── Label ──────────────────────────────────────────────────────────────── */
const FieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-[10px] font-extrabold uppercase tracking-[0.13em] text-slate-400 mb-1.5">{children}</p>
);

/* ─── Shared input class ─────────────────────────────────────────────────── */
const inputCls = 'w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm text-navy-900 placeholder-slate-300 focus:outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 transition-all';

function normalizeCourtName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/* ═══════════════════════════════════════════════════════════════════════════ */
export const CourtsPage: React.FC = () => {
  const { t } = useTranslation(['courts', 'common', 'nav']);

  const { courts, courtSlots, bookings, refreshCourtsAndSlots, ensureCourtSlotsLoaded, courtPricingByCourtId } = useAppData();

  useEffect(() => {
    void ensureCourtSlotsLoaded();
  }, [ensureCourtSlotsLoaded]);
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editCourt, setEditCourt] = useState<Court | null>(null);
  const [form, setForm] = useState<Partial<Court>>(emptyForm());
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [formSlots, setFormSlots] = useState<FormSlot[]>([]);
  const [formRateBands, setFormRateBands] = useState<RateBandForm[]>(DEFAULT_RATE_BANDS);
  const [formImages, setFormImages] = useState<string[]>([]);
  const [customFacility, setCustomFacility] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [deleteConfirm, setDeleteConfirm] = useState<Court | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [drawerCourt, setDrawerCourt] = useState<Court | null>(null);
  const [drawerSlotsDate, setDrawerSlotsDate] = useState(() => new Date().toISOString().slice(0, 10));
  /* ── filtering ── */
  const filtered = useMemo(() => courts.filter(c => {
    const q = search.toLowerCase();
    if (q && !c.name.toLowerCase().includes(q)) return false;
    if (filterStatus && c.status !== filterStatus) return false;
    return true;
  }), [courts, search, filterStatus]);

  useEffect(() => {
    if (drawerCourt) setDrawerSlotsDate(new Date().toISOString().slice(0, 10));
  }, [drawerCourt]);

  const minTierPrice = formRateBands.flatMap(b => b.tiers).reduce(
    (min, t) => (t.price > 0 && t.price < min ? t.price : min),
    Number.POSITIVE_INFINITY
  );
  const effectiveBaseHourly =
    Number.isFinite(minTierPrice) && minTierPrice < Number.POSITIVE_INFINITY
      ? minTierPrice
      : typeof form.baseHourlyPrice === 'number' && form.baseHourlyPrice > 0
        ? form.baseHourlyPrice
        : editCourt && editCourt.baseHourlyPrice > 0
          ? editCourt.baseHourlyPrice
          : 13;

  /* ── open add ── */
  const openAdd = () => {
    setEditCourt(null);
    setForm(emptyForm());
    setFormErrors({});
    const bands = cloneDefaultRateBands();
    setFormRateBands(bands);
    setFormSlots(buildDefaultFormSlots([], bands));
    setFormImages([]);
    setCustomFacility('');
    setModalOpen(true);
  };

  /* ── open edit ── */
  const openEdit = (c: Court) => {
    setEditCourt(c);
    setForm({ ...c });
    setFormErrors({});
    setFormImages(c.images && c.images.length > 0 ? c.images : c.image ? [c.image] : []);
    const existingSlotState = courtSlots
      .filter(s => s.courtId === c.courtId)
      .map(s => ({
        id: s.slotId,
        startTime: s.startTime,
        isBlocked: s.isBlocked,
      }));
    const fallbackBands = cloneDefaultRateBands();
    setFormRateBands(fallbackBands);
    setFormSlots(buildDefaultFormSlots(existingSlotState, fallbackBands));
    setCustomFacility('');
    setModalOpen(true);
    const pricing = courtPricingByCourtId[c.courtId];
    if (pricing?.bands?.length) {
      applyPricingBandsFromApi(pricing.bands, existingSlotState);
    }
  };

  const applyPricingBandsFromApi = (
    bands: Array<{
      label: string;
      startLocalTime: string;
      endLocalTime: string;
      tiers?: Array<{ durationMinutes: number; priceMinor: string }>;
    }>,
    existingSlotState: Array<Pick<FormSlot, 'id' | 'startTime' | 'isBlocked'>> = [],
  ) => {
    const mapped = bands.map(b => ({
      label: b.label,
      startLocalTime: b.startLocalTime,
      endLocalTime: b.endLocalTime,
      tiers: (b.tiers ?? []).map(t => ({
        durationMinutes: t.durationMinutes,
        price: Number(t.priceMinor) / 100
      }))
    }));
    setFormRateBands(mapped);
    setFormSlots(buildDefaultFormSlots(existingSlotState, mapped));
  };

  const updateBandScheduleField = (bandIdx: number, field: 'startLocalTime' | 'endLocalTime', value: string) => {
    setFormRateBands(prev => {
      const next = prev.map((b, i) => (
        i === bandIdx ? { ...b, [field]: value.slice(0, 5) } : b
      ));
      setFormSlots(current => rebuildFormSlotsFromBands(next, current));
      return next;
    });
  };

  const addRateBand = () => {
    setFormRateBands(prev => {
      const last = prev[prev.length - 1];
      const next: RateBandForm[] = [
        ...prev,
        {
          label: `Segment ${prev.length + 1}`,
          startLocalTime: last?.endLocalTime ?? '10:00',
          endLocalTime: '00:00',
          tiers: (last?.tiers ?? DEFAULT_RATE_BANDS[0].tiers).map(t => ({ ...t })),
        }
      ];
      setFormSlots(current => rebuildFormSlotsFromBands(next, current));
      return next;
    });
  };

  const removeRateBand = (bandIdx: number) => {
    setFormRateBands(prev => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, i) => i !== bandIdx);
      setFormSlots(current => rebuildFormSlotsFromBands(next, current));
      return next;
    });
  };

  /* ── image handling ── */
  const handleImageFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).slice(0, 8).forEach(file => {
      const validationError = validateImageFile(file);
      if (validationError) {
        showToast({ type: 'error', title: 'Invalid image', message: validationError });
        return;
      }
      const reader = new FileReader();
      reader.onload = e => {
        const url = e.target?.result as string;
        setFormImages(prev => {
          const next = [...prev, url];
          if (next.length === 1) setForm(p => ({ ...p, image: url }));
          return next;
        });
      };
      reader.readAsDataURL(file);
    });
  };

  const removeFormImage = (idx: number) => {
    setFormImages(prev => {
      const next = prev.filter((_, i) => i !== idx);
      setForm(p => ({ ...p, image: next[0] ?? undefined }));
      return next;
    });
  };

  const setPrimaryImage = (idx: number) => {
    setFormImages(prev => {
      const next = [...prev];
      const [picked] = next.splice(idx, 1);
      next.unshift(picked);
      setForm(p => ({ ...p, image: picked }));
      return next;
    });
  };

  /* ── slot time helpers ── */
  const to12h = (t: string) => {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    const period = h < 12 ? 'AM' : 'PM';
    const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
  };

  const availabilityHeaderLabel = useMemo(() => {
    if (formRateBands.length === 0) return 'Availability';
    let minStart = 24 * 60;
    let maxEnd = 0;
    for (const band of formRateBands) {
      minStart = Math.min(minStart, toMinutes(band.startLocalTime));
      maxEnd = Math.max(maxEnd, bandEndMinutes(band.endLocalTime));
    }
    const endLabel = maxEnd >= 24 * 60 ? 'midnight' : to12h(timeFromMinutes(maxEnd));
    return `Availability (${to12h(timeFromMinutes(minStart))} – ${endLabel})`;
  }, [formRateBands]);

  /* ── slot price/status (time rows are fixed by policy) ── */
  const updateFormSlot = (idx: number, field: keyof FormSlot, value: string | number | boolean) =>
    setFormSlots(prev => prev.map((s, i) => {
      if (i !== idx) return s;
      return { ...s, [field]: value };
    }));

  /* ── validate ── */
  const validate = () => {
    const errs: Record<string, string> = {};
    const name = (form.name ?? '').trim();
    if (!name) {
      errs.name = 'Name is required.';
    } else if (name.length < 2) {
      errs.name = 'Name must be at least 2 characters.';
    } else if (name.length > 120) {
      errs.name = 'Name must be 120 characters or fewer.';
    } else {
      const normalized = normalizeCourtName(name);
      const duplicate = courts.find(
        (c) => normalizeCourtName(c.name) === normalized && c.courtId !== editCourt?.courtId
      );
      if (duplicate) {
        errs.name = `A court named "${duplicate.name}" already exists.`;
      }
    }

    const description = (form.description ?? '').trim();
    if (description.length > 200) {
      errs.description = 'Description must be 200 characters or fewer.';
    }

    for (const band of formRateBands) {
      if (!band.label.trim()) {
        errs.rateBands = 'Each rate band needs a label.';
        break;
      }
      for (const tier of band.tiers) {
        if (!tier.price || tier.price <= 0) {
          errs.rateBands = `Set a positive price for ${band.label} (${tier.durationMinutes} min).`;
          break;
        }
      }
    }

    if (!errs.rateBands) {
      const overlapErr = bandsOverlapError(formRateBands);
      if (overlapErr) errs.rateBands = overlapErr;
    }

    if (formSlots.length === 0) errs.slots = 'No slot rows generated. Please reopen the form.';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const buildPricingPayload = () => {
    const validStarts = new Set(getSlotStartsFromBands(formRateBands));
    return {
      allowedDurationMinutes: [60, 90, 120],
      bands: formRateBands.map((band, index) => ({
        label: band.label.trim(),
        startLocalTime: band.startLocalTime,
        endLocalTime: band.endLocalTime,
        sortOrder: index,
        tiers: band.tiers.map(t => ({
          durationMinutes: t.durationMinutes,
          priceMinor: Math.round(t.price * 100)
        }))
      })),
      blockedSlotStarts: formSlots
        .filter(s => s.isBlocked && validStarts.has(s.startTime))
        .map(s => s.startTime)
    };
  };

  const buildInlineCourtImages = () =>
    formImages
      .filter((value) => value.startsWith('data:image/'))
      .map((dataUrl, index) => {
        const mimeMatch = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
        const mimeType = mimeMatch?.[1] ?? 'image/png';
        const extension = mimeType.split('/')[1] ?? 'png';
        const commaIndex = dataUrl.indexOf(',');
        return {
          filename: `court-image-${index}.${extension}`,
          mimeType,
          base64Data: commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl
        };
      });

  /* ── save ── */
  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    let courtMetadataSaved = false;
    let savedCourtId: string | null = null;
    try {
      const existingImageIds = formImages
        .map((value) => parseFileIdFromContentUrl(value))
        .filter((value): value is string => Boolean(value));
      const courtBody = {
        name: form.name.trim(),
        surface: (form.description || 'Padel').trim(),
        basePrice: effectiveBaseHourly,
        isIndoor: form.indoorOutdoor === 'Indoor',
        isActive: form.status === 'Active',
        privacyCurtainsAvailable: Boolean(form.privacyCurtainsAvailable),
        rules: {
          facilities: form.facilities || [],
          operationalStatus: form.status
        }
      };
      const fullPayload = {
        court: courtBody,
        pricing: buildPricingPayload(),
        images: buildInlineCourtImages(),
        existingImageIds
      };

      if (editCourt) {
        savedCourtId = editCourt.courtId;
        await adminApi.saveCourtFull(fullPayload, editCourt.courtId);
        courtMetadataSaved = true;
        await refreshCourtsAndSlots();
        showToast({ type: 'success', title: 'Court updated', message: `${form.name} has been updated.` });
      } else {
        const created = await adminApi.saveCourtFull(fullPayload) as { id?: string };
        savedCourtId = created?.id ?? null;
        courtMetadataSaved = true;
        await refreshCourtsAndSlots();
        showToast({ type: 'success', title: 'Court added', message: `${form.name} has been created.` });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      if (courtMetadataSaved && savedCourtId) {
        try {
          await refreshCourtsAndSlots();
        } catch {
          /* ignore refresh failure */
        }
        showToast({
          type: 'error',
          title: 'Schedule not fully saved',
          message: 'Court details were saved, but the time slot schedule could not be updated. Please try saving again.'
        });
      } else {
        showToast({ type: 'error', title: 'Unable to save court', message });
      }
      setSaving(false);
      return;
    }
    setSaving(false);
    setModalOpen(false);
  };

  /* ── delete ── */
  const handleDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    try {
      const result = await adminApi.deleteCourt(deleteConfirm.courtId) as {
        code?: string;
        message?: string;
      } | null;
      await refreshCourtsAndSlots();
      if (result?.code === 'COURT_SOFT_DISABLED') {
        showToast({
          type: 'success',
          title: 'Court marked inactive',
          message: result.message ?? `${deleteConfirm.name} has upcoming bookings and was disabled instead of deleted.`,
        });
      } else {
        showToast({
          type: 'success',
          title: 'Court deleted',
          message: result?.message ?? `${deleteConfirm.name} has been removed.`,
        });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to delete court', message });
      setDeleting(false);
      return;
    }
    setDeleting(false);
    setDeleteConfirm(null);
    if (drawerCourt?.courtId === deleteConfirm.courtId) setDrawerCourt(null);
  };

  const toggleFacility = (f: string) => setForm(prev => ({
    ...prev,
    facilities: prev.facilities?.includes(f)
      ? prev.facilities.filter(x => x !== f)
      : [...(prev.facilities || []), f],
  }));

  const addCustomFacilitiesFromInput = () => {
    const raw = customFacility.trim();
    if (!raw) return;
    const parts = raw.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
    if (parts.length === 0) return;
    const seen = new Set(form.facilities || []);
    const toAdd: string[] = [];
    for (const p of parts) {
      if (!seen.has(p)) {
        seen.add(p);
        toAdd.push(p);
      }
    }
    if (toAdd.length > 0) {
      setForm(p => ({ ...p, facilities: [...(p.facilities || []), ...toAdd] }));
    }
    setCustomFacility('');
  };

  const drawerSlots = useMemo(() => {
    if (!drawerCourt) return [];
    const dayOfWeek = utcDayOfWeekFromDateStr(drawerSlotsDate);
    return courtSlots
      .filter(s => s.courtId === drawerCourt.courtId)
      .filter(s => s.dayOfWeek === undefined || s.dayOfWeek === dayOfWeek)
      .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
  }, [drawerCourt, courtSlots, drawerSlotsDate]);

  /* ══════════════════════════════════════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════════════════════════════════════ */
  return (
    <div className="space-y-5">
      {/* Page Hero Header */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
        {/* Gold gradient top bar */}
        <div className="h-[3px]" style={{ background: 'linear-gradient(90deg, #b07d26 0%, #fdc425 50%, transparent 100%)' }} />

        <div className="px-5 py-5 sm:px-7 sm:py-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">

          {/* — Left: icon + text — */}
          <div className="flex items-center gap-4 sm:gap-5 flex-1 min-w-0">
            {/* Icon box with ambient glow */}
            <div className="relative flex-shrink-0">
              <div className="absolute inset-0 rounded-2xl blur-md opacity-30" style={{ backgroundColor: '#fdc425' }} />
              <div className="relative w-14 h-14 rounded-2xl flex items-center justify-center border border-yellow-200/60" style={{ background: 'linear-gradient(135deg, rgba(253,196,37,0.18) 0%, rgba(176,125,38,0.12) 100%)' }}>
                <LayoutGrid className="w-7 h-7" style={{ color: '#b07d26' }} />
              </div>
            </div>

            {/* Title block */}
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] mb-2" style={{ color: '#b07d26' }}>
                {t('eyebrow')}
              </p>
              <h1 className="font-display text-[24px] font-bold text-navy-900 leading-none tracking-tight">
                {t('title')}
              </h1>
              <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                  {t('active', { count: courts.filter(c => c.status === 'Active').length })}
                </span>
                {courts.filter(c => c.status === 'Inactive').length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400 inline-block" />
                    {t('inactive', { count: courts.filter(c => c.status === 'Inactive').length })}
                  </span>
                )}
                <span className="text-slate-200 text-xs">·</span>
                <span className="text-[11px] text-slate-400">{t('total', { count: courts.length })}</span>
              </div>
            </div>
          </div>

          <Button
            variant="gold"
            size="sm"
            icon={<Plus className="w-4 h-4" />}
            onClick={openAdd}
            className="flex-shrink-0 self-end sm:self-auto"
          >
            Add Court
          </Button>
        </div>
      </div>


      <SearchAndFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search courts..."
        filters={[
          { key: 'status', label: 'All Statuses', options: STATUSES.map(s => ({ value: s, label: s })), value: filterStatus, onChange: setFilterStatus },
        ]}
      />

      {filtered.length === 0 ? (
        <EmptyState title="No courts found" description="Try adjusting your search or add a new court."
          action={{ label: 'Add Court', onClick: openAdd, icon: <Plus className="w-4 h-4" /> }} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map(court => (
            <div key={court.courtId} className="bg-white rounded-xl border border-slate-100 shadow-card overflow-hidden hover:shadow-card-hover transition-shadow duration-200 flex flex-col">
              <div className="h-36 bg-slate-200 overflow-hidden relative flex-shrink-0">
                {(court.images && court.images.length > 0) || court.image
                  ? <CourtCardImage images={court.images && court.images.length > 0 ? court.images : court.image ? [court.image] : []} courtName={court.name} />
                  : <div className="w-full h-full flex items-center justify-center"><Trophy className="w-12 h-12 text-slate-300" /></div>}
                <div className="absolute top-3 right-3"><CourtStatusBadge status={court.status} /></div>
              </div>
              <div className="p-4 flex flex-col flex-1">
                <h3 className="text-sm font-semibold text-navy-900 mb-2">{court.name}</h3>
                {/* Facilities — flex-1 pushes action bar to bottom */}
                <div className="flex-1 flex items-start content-start flex-wrap gap-1 mb-3 min-h-[28px]">
                  {court.privacyCurtainsAvailable && (
                    <span className="text-xs bg-gold-50 text-gold-700 border border-gold-200 px-2 py-0.5 rounded-full">Privacy curtains</span>
                  )}
                  {court.facilities.slice(0, 3).map(f => (
                    <span key={f} className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">{f}</span>
                  ))}
                  {court.facilities.length > 3 && (
                    <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">+{court.facilities.length - 3}</span>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                  <button
                    onClick={() => setDrawerCourt(court)}
                    className="flex-1 flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-semibold bg-navy-900 text-white hover:bg-navy-800 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" /> Details
                  </button>
                  <button
                    onClick={() => openEdit(court)}
                    className="flex items-center justify-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 bg-white hover:bg-slate-50 hover:border-slate-300 transition-colors"
                  >
                    <Edit className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    onClick={() => setDeleteConfirm(court)}
                    className="flex items-center justify-center w-8 h-8 rounded-lg bg-red-50 text-red-400 hover:bg-red-100 hover:text-red-500 transition-colors flex-shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Add / Edit Court — Right-side Drawer ─────────────────────────── */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end items-stretch"
          style={{ backgroundColor: 'rgba(11,28,48,0.45)', backdropFilter: 'blur(2px)' }}
        >
          <div className="w-full max-w-3xl bg-white flex flex-col shadow-2xl border-l border-slate-100">

            {/* Header */}
            <div className="flex items-start justify-between px-8 py-5 border-b border-slate-100 flex-shrink-0">
              <div>
                <h2 className="font-display text-xl font-bold text-navy-900">
                  {editCourt ? `Edit ${editCourt.name}` : 'Add New Court'}
                </h2>
                <p className="text-sm text-slate-400 mt-0.5">Configure details, availability, and pricing for this facility.</p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-full hover:bg-slate-100 transition-colors text-slate-400 hover:text-slate-600 flex-shrink-0 ml-4"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable content */}
            <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6">

              {/* Basic details — court name */}
              <div>
                <FieldLabel>Court Name</FieldLabel>
                <input
                  type="text"
                  value={form.name || ''}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Al-Seef Court"
                  className={inputCls}
                />
                {formErrors.name && <p className="text-xs text-red-500 mt-1">{formErrors.name}</p>}
              </div>

              <div>
                <FieldLabel>Indoor / outdoor</FieldLabel>
                <select
                  value={form.indoorOutdoor || 'Indoor'}
                  onChange={e => setForm(p => ({ ...p, indoorOutdoor: e.target.value as IndoorOutdoor }))}
                  className={inputCls}
                >
                  {INDOOR_OUTDOOR_OPTIONS.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-navy-900">Privacy curtains available</p>
                  <p className="text-xs text-slate-500 mt-0.5">Guests can request free privacy curtains when booking this court.</p>
                </div>
                <Toggle
                  checked={Boolean(form.privacyCurtainsAvailable)}
                  onChange={v => setForm(p => ({ ...p, privacyCurtainsAvailable: v }))}
                />
              </div>

              {/* Description */}
              <div>
                <FieldLabel>Description</FieldLabel>
                <textarea
                  value={form.description || ''}
                  onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                  placeholder="Briefly describe the court, surface type, or special instructions…"
                  rows={3}
                  className="w-full p-3 bg-white border border-slate-200 rounded-lg text-sm text-navy-900 placeholder-slate-300 focus:outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 transition-all resize-none"
                />
                {formErrors.description && <p className="text-xs text-red-500 mt-1">{formErrors.description}</p>}
              </div>

              {/* Facilities */}
              <div>
                <FieldLabel>Facilities</FieldLabel>
                <div className="flex flex-wrap gap-2">
                  {/* Predefined options */}
                  {ALL_FACILITIES.map(f => (
                    <button
                      key={f} type="button" onClick={() => toggleFacility(f)}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-all ${form.facilities?.includes(f)
                          ? 'bg-navy-900 text-white border-navy-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-navy-400'
                        }`}
                    >
                      {f}
                    </button>
                  ))}
                  {/* Custom added options */}
                  {(form.facilities || [])
                    .filter(f => !ALL_FACILITIES.includes(f))
                    .map(f => (
                      <span key={f} className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-full border bg-gold-50 text-gold-700 border-gold-200">
                        {f}
                        <button
                          type="button"
                          onClick={() => setForm(p => ({ ...p, facilities: p.facilities?.filter(x => x !== f) }))}
                          className="ml-0.5 hover:text-red-500 transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))
                  }
                </div>
                {/* Add custom facility */}
                <div className="flex items-center gap-2 mt-2.5">
                  <input
                    type="text"
                    value={customFacility}
                    onChange={e => setCustomFacility(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && customFacility.trim()) {
                        e.preventDefault();
                        addCustomFacilitiesFromInput();
                      }
                    }}
                    placeholder="Custom facility — or several: Lockers, Pro shop, …"
                    className="flex-1 h-8 px-3 bg-white border border-dashed border-slate-300 rounded-lg text-xs text-navy-900 placeholder-slate-300 focus:outline-none focus:border-gold-500 focus:ring-1 focus:ring-gold-500/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={addCustomFacilitiesFromInput}
                    disabled={!customFacility.trim()}
                    className="h-8 px-3 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors disabled:opacity-40 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">Enter or Add — use commas, semicolons, or line breaks for a CSV-style list (duplicates skipped).</p>
              </div>

              {/* Multi-image upload — directly above slot pricing */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <FieldLabel>Court Images</FieldLabel>
                  {formImages.length > 0 && (
                    <span className="text-[10px] text-slate-400 font-medium">{formImages.length} / 8 selected · first image is primary</span>
                  )}
                </div>

                {/* Hidden file input */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ALLOWED_IMAGE_ACCEPT}
                  multiple
                  className="hidden"
                  onChange={e => {
                    handleImageFiles(e.target.files);
                    e.target.value = '';
                  }}
                />

                {/* Drop zone */}
                <div
                  className="w-full border-2 border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer group relative overflow-hidden"
                  style={{ height: formImages.length === 0 ? '11rem' : '5rem' }}
                  onClick={() => {
                    const input = fileInputRef.current;
                    if (!input) return;
                    input.value = '';
                    input.click();
                  }}
                  onDragOver={e => { e.preventDefault(); e.stopPropagation(); }}
                  onDrop={e => { e.preventDefault(); handleImageFiles(e.dataTransfer.files); }}
                >
                  <div className="z-10 flex flex-col items-center text-center px-4">
                    <ImageIcon className={`text-slate-300 mb-2 group-hover:text-gold-400 transition-colors ${formImages.length === 0 ? 'w-9 h-9' : 'w-5 h-5'}`} />
                    {formImages.length === 0 ? (
                      <>
                        <p className="text-sm font-medium text-slate-600">Click to upload or drag and drop</p>
                        <p className="text-xs text-slate-400 mt-1">PNG, JPG · up to 8 images · 5 MB each</p>
                      </>
                    ) : (
                      <p className="text-xs font-medium text-slate-500">Add more images</p>
                    )}
                  </div>
                </div>

                {/* Image grid */}
                {formImages.length > 0 && (
                  <div className="grid grid-cols-6 gap-2 mt-3">
                    {formImages.map((src, idx) => (
                      <div key={idx} className="relative group rounded-lg overflow-hidden border border-slate-100 aspect-square bg-slate-100">
                        <img src={src} alt={`Court image ${idx + 1}`} className="w-full h-full object-cover" />

                        {/* Primary badge */}
                        {idx === 0 && (
                          <div className="absolute top-1 left-1 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide"
                            style={{ backgroundColor: 'rgba(176,125,38,0.9)', color: '#fff' }}>
                            <Star className="w-2.5 h-2.5" /> Primary
                          </div>
                        )}

                        {/* Overlay actions */}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
                          {idx !== 0 && (
                            <button
                              type="button"
                              onClick={e => { e.stopPropagation(); setPrimaryImage(idx); }}
                              title="Set as primary"
                              className="p-1 bg-white/90 rounded-full hover:bg-white transition-colors"
                            >
                              <Star className="w-3 h-3 text-gold-600" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={e => { e.stopPropagation(); removeFormImage(idx); }}
                            title="Remove"
                            className="p-1 bg-white/90 rounded-full hover:bg-red-50 transition-colors"
                          >
                            <X className="w-3 h-3 text-red-500" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-navy-900">Rate bands (BD)</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Flat price per booking duration within each time window. Changes here apply only to this court when you save.
                    </p>
                    {formErrors.rateBands && <p className="text-xs text-red-500 mt-1">{formErrors.rateBands}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={addRateBand}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gold-700 bg-gold-50 border border-gold-200 rounded-lg hover:bg-gold-100 transition-colors shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add segment
                  </button>
                </div>

                <div className="space-y-3">
                  {formRateBands.map((band, bandIdx) => (
                    <div key={bandIdx} className="border border-slate-100 rounded-xl p-4 bg-slate-50/50">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <p className="text-[10px] font-extrabold uppercase tracking-[0.13em] text-slate-400">
                          Segment {bandIdx + 1}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeRateBand(bandIdx)}
                          disabled={formRateBands.length <= 1}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-red-500 hover:bg-red-50 rounded-md transition-colors disabled:opacity-40 disabled:pointer-events-none"
                        >
                          <Trash2 className="w-3 h-3" />
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                        <div>
                          <FieldLabel>Label</FieldLabel>
                          <input
                            type="text"
                            value={band.label}
                            onChange={e => setFormRateBands(prev => prev.map((b, i) => (
                              i === bandIdx ? { ...b, label: e.target.value } : b
                            )))}
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <FieldLabel>Start</FieldLabel>
                          <input
                            type="time"
                            value={band.startLocalTime}
                            onChange={e => updateBandScheduleField(bandIdx, 'startLocalTime', e.target.value)}
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <FieldLabel>End</FieldLabel>
                          <input
                            type="time"
                            value={band.endLocalTime === '00:00' ? '00:00' : band.endLocalTime}
                            onChange={e => updateBandScheduleField(bandIdx, 'endLocalTime', e.target.value)}
                            className={inputCls}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {band.tiers.map((tier, tierIdx) => (
                          <div key={tier.durationMinutes}>
                            <FieldLabel>{tier.durationMinutes} min</FieldLabel>
                            <div className="relative">
                              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 text-[11px] font-semibold">BD</span>
                              <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={tier.price > 0 ? tier.price : ''}
                                onChange={e => {
                                  const v = e.target.value;
                                  setFormRateBands(prev => prev.map((b, i) => {
                                    if (i !== bandIdx) return b;
                                    return {
                                      ...b,
                                      tiers: b.tiers.map((t, j) => (
                                        j === tierIdx
                                          ? { ...t, price: v === '' ? 0 : Number.parseFloat(v) || 0 }
                                          : t
                                      ))
                                    };
                                  }));
                                }}
                                className="w-full h-10 pl-8 pr-2 bg-white border border-slate-200 rounded-lg text-sm"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <h3 className="font-display text-base font-bold text-navy-900">{availabilityHeaderLabel}</h3>
                  <p className="mt-1 text-xs text-slate-500 mb-2">
                    Slots follow rate band windows. Gaps between segments are not bookable. Toggle 30-minute starts off to block bookings.
                  </p>
                  <div className="border border-slate-100 rounded-xl overflow-hidden shadow-sm max-h-64 overflow-y-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b border-slate-100 sticky top-0">
                        <tr>
                          {['Period', 'Time', 'Status'].map(h => (
                            <th key={h} className="py-2 px-3 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {formSlots.map((slot, idx) => (
                          <tr key={slot.id} className={slot.isBlocked ? 'opacity-55' : ''}>
                            <td className="py-2 px-3 text-sm text-navy-900">{slot.label || '—'}</td>
                            <td className="py-2 px-3 text-xs font-semibold tabular-nums">
                              {to12h(slot.startTime)} – {to12h(slot.endTime)}
                            </td>
                            <td className="py-2 px-3">
                              <button
                                type="button"
                                onClick={() => updateFormSlot(idx, 'isBlocked', !slot.isBlocked)}
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${slot.isBlocked
                                  ? 'bg-slate-100 text-slate-400'
                                  : 'bg-emerald-50 text-emerald-600'
                                }`}
                              >
                                {slot.isBlocked ? 'Blocked' : 'Open'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {formErrors.slots && <p className="text-xs text-red-500 mt-1">{formErrors.slots}</p>}
                </div>
              </div>

            </div>{/* /scroll */}

            {/* Footer */}
            <div className="px-8 py-5 border-t border-slate-100 flex-shrink-0 flex flex-wrap items-center gap-x-4 gap-y-3 justify-between">
              <div className="min-w-0 flex-1">
                {formErrors.slots && (
                  <div className="flex items-center gap-1.5 text-xs text-red-500">
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                    {formErrors.slots}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 shrink-0 justify-end ml-auto">
                <div className="flex items-center gap-3 pr-2 border-r border-slate-100 mr-1">
                  <span
                    className={`text-[10px] font-extrabold uppercase tracking-[0.13em] ${
                      form.status === 'Active' ? 'text-slate-400' :
                        form.status === 'Maintenance' ? 'text-amber-600' : 'text-slate-500'
                    }`}
                  >
                    {form.status === 'Active' ? 'Active' : form.status === 'Maintenance' ? 'Maintenance' : 'Inactive'}
                  </span>
                  <Toggle
                    checked={form.status === 'Active'}
                    onChange={v => setForm(p => ({ ...p, status: v ? 'Active' : 'Inactive' }))}
                  />
                </div>
                <button
                  onClick={() => setModalOpen(false)}
                  className="px-5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave} disabled={saving}
                  className="px-6 py-2.5 text-sm font-semibold bg-gold-500 hover:bg-gold-400 text-navy-950 rounded-lg transition-colors shadow-sm disabled:opacity-50"
                >
                  {saving ? 'Saving…' : editCourt ? 'Save Changes' : 'Save Court'}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
        title="Delete Court"
        message={`Are you sure you want to delete "${deleteConfirm?.name}"? This action cannot be undone.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
      />


      {/* Court Detail Drawer */}
      <Drawer
        isOpen={!!drawerCourt}
        onClose={() => setDrawerCourt(null)}
        title={drawerCourt?.name || ''}
        subtitle={drawerCourt ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
            Status: {drawerCourt.status}
          </span>
        ) : undefined}
        width="max-w-2xl"
      >
        {drawerCourt && (
          <div className="space-y-5">
            {/* Image carousel */}
            <CourtImageCarousel
              images={drawerCourt.images && drawerCourt.images.length > 0 ? drawerCourt.images : drawerCourt.image ? [drawerCourt.image] : []}
              courtName={drawerCourt.name}
            />

            {drawerCourt.description && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Description</p>
                <p className="text-sm text-slate-600">{drawerCourt.description}</p>
              </div>
            )}
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Privacy curtains</p>
              <p className="text-sm text-slate-600">
                {drawerCourt.privacyCurtainsAvailable ? 'Available (free for guests)' : 'Not available'}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Facilities</p>
              <div className="flex flex-wrap gap-1.5">
                {drawerCourt.facilities.map(f => (
                  <span key={f} className="text-xs bg-navy-50 text-navy-700 border border-navy-100 px-2.5 py-1 rounded-full">{f}</span>
                ))}
              </div>
            </div>
            {drawerSlots.length > 0 && (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Slots</p>
                  <input
                    type="date"
                    value={drawerSlotsDate}
                    onChange={e => setDrawerSlotsDate(e.target.value)}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-navy-800 outline-none transition-colors hover:border-slate-300 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20"
                    aria-label="Select slot date"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {drawerSlots.map(slot => (
                    (() => {
                      const isInactiveByConfig = slot.isBlocked || !slot.isActive;
                      const isBlockedByAdmin = false;
                      const isBlockedState = isInactiveByConfig || isBlockedByAdmin;
                      const isBookedByUser = !isInactiveByConfig && !isBlockedByAdmin && bookings.some(
                        b => b.courtId === slot.courtId && b.date === drawerSlotsDate && b.startTime === slot.startTime && b.endTime === slot.endTime && b.status !== 'Cancelled'
                      );

                      const tone = isBlockedState
                          ? 'bg-red-50 border-red-200 text-red-600'
                          : isBookedByUser
                            ? 'bg-amber-50 border-amber-200 text-amber-700'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-700';

                      const iconTone = isBlockedState
                          ? 'text-red-500'
                          : isBookedByUser
                            ? 'text-amber-500'
                            : 'text-emerald-500';

                      return (
                        <div
                          key={slot.slotId}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl border text-xs font-medium transition-colors ${tone}`}
                        >
                          <Clock className={`w-3 h-3 flex-shrink-0 ${iconTone}`} />
                          <span className="tabular-nums font-semibold leading-none whitespace-nowrap">{to12h(slot.startTime)}–{to12h(slot.endTime)}</span>
                        </div>
                      );
                    })()
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-500">
                  <span className="text-slate-400">Color code:</span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Available
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    Booked by User
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-red-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                    Blocked by Admin
                  </span>
                </div>
              </div>
            )}
            <div className="flex gap-2 pt-2">
              <Button variant="outline" size="sm" icon={<Edit className="w-4 h-4" />} onClick={() => { setDrawerCourt(null); openEdit(drawerCourt); }} className="flex-1">Edit Court</Button>
              <Button variant="danger" size="sm" icon={<Trash2 className="w-4 h-4" />} onClick={() => setDeleteConfirm(drawerCourt)}>Delete</Button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
