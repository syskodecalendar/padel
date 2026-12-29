import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Eye, Pencil as Edit, Trash2, Award } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/ui/Button';
import { SearchAndFilterBar } from '../../components/ui/SearchAndFilterBar';
import { CoachStatusBadge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal, ConfirmDialog } from '../../components/ui/Modal';
import { Drawer } from '../../components/ui/Drawer';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatDate } from '../../utils/formatters';
import type { Coach, CoachStatus, CoachSpecialization } from '../../types';
import { adminApi } from '../../api/client';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

const STATUSES: CoachStatus[] = ['Active', 'Inactive', 'On Leave'];
const SPECIALIZATIONS: CoachSpecialization[] = ['Beginner Training', 'Advanced Coaching', 'Youth Programs', 'Tournament Prep', 'Fitness & Conditioning'];

function coachStatusToApi(s: CoachStatus | undefined): string {
  if (s === 'Inactive') return 'INACTIVE';
  if (s === 'On Leave') return 'ON_LEAVE';
  return 'ACTIVE';
}

const emptyForm = (): Partial<Coach> => ({
  firstName: '', lastName: '', email: '', phone: '',
  specialization: 'Beginner Training', availability: '', status: 'Active',
  bio: '', certifications: [], sessions: [],
});

export const CoachesPage: React.FC = () => {
  const { t } = useTranslation(['members', 'common', 'nav']);

  const { coaches, refreshCoaches } = useAppData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [filterSpec, setFilterSpec] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editCoach, setEditCoach] = useState<Coach | null>(null);
  const [form, setForm] = useState<Partial<Coach>>(emptyForm());
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<Coach | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [drawerCoach, setDrawerCoach] = useState<Coach | null>(null);
  const [certInput, setCertInput] = useState('');

  const { heroMonth, heroYear } = useMemo(() => {
    const t = new Date();
    return { heroMonth: t.getMonth(), heroYear: t.getFullYear() };
  }, []);

  const coachStats = useMemo(
    () => ({
      active: coaches.filter(c => c.status === 'Active').length,
    }),
    [coaches],
  );

  const filtered = useMemo(() => {
    return coaches.filter(c => {
      const q = search.toLowerCase();
      if (q && !c.fullName.toLowerCase().includes(q) && !c.email.toLowerCase().includes(q)) return false;
      if (filterSpec && c.specialization !== filterSpec) return false;
      if (filterStatus && c.status !== filterStatus) return false;
      return true;
    });
  }, [coaches, search, filterSpec, filterStatus]);

  const openAdd = () => { setEditCoach(null); setForm(emptyForm()); setFormErrors({}); setCertInput(''); setModalOpen(true); };
  const openEdit = (c: Coach) => { setEditCoach(c); setForm({ ...c }); setFormErrors({}); setCertInput(''); setModalOpen(true); };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.firstName?.trim()) errs.firstName = 'First name is required.';
    if (!form.lastName?.trim()) errs.lastName = 'Last name is required.';
    if (!form.email?.trim()) errs.email = 'Email is required.';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    const fullName = `${form.firstName} ${form.lastName}`.trim();
    try {
      if (editCoach) {
        await adminApi.updateCoach(editCoach.coachId, {
          fullName,
          email: form.email ?? '',
          phone: form.phone ?? null,
          status: coachStatusToApi(form.status as CoachStatus),
          bio: form.bio ?? '',
          specialties: form.specialization ? [form.specialization] : [],
          certifications: form.certifications ?? []
        });
        showToast({ type: 'success', title: 'Coach updated' });
      } else {
        await adminApi.createCoach({
          fullName,
          email: form.email ?? null,
          phone: form.phone ?? null,
          status: coachStatusToApi(form.status as CoachStatus),
          bio: form.bio ?? '',
          specialties: form.specialization ? [form.specialization] : [],
          certifications: form.certifications ?? []
        });
        showToast({ type: 'success', title: 'Coach added', message: fullName });
      }
      await refreshCoaches();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to save coach', message });
      setSaving(false);
      return;
    }
    setSaving(false);
    setModalOpen(false);
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    try {
      await adminApi.deleteCoach(deleteConfirm.coachId);
      await refreshCoaches();
      showToast({ type: 'success', title: 'Coach deleted' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to delete coach', message });
      setDeleting(false);
      return;
    }
    setDeleting(false);
    setDeleteConfirm(null);
    if (drawerCoach?.coachId === deleteConfirm.coachId) setDrawerCoach(null);
  };

  const addCert = () => {
    if (!certInput.trim()) return;
    setForm(p => ({ ...p, certifications: [...(p.certifications || []), certInput.trim()] }));
    setCertInput('');
  };
  const removeCert = (cert: string) => setForm(p => ({ ...p, certifications: p.certifications?.filter(c => c !== cert) }));

  const columns = [
    { key: 'coachId', header: 'ID', render: (v: unknown) => <span className="font-mono text-xs text-slate-400">{v as string}</span> },
    { key: 'fullName', header: 'Full Name', render: (v: unknown) => <span className="font-medium">{v as string}</span>, sortable: true },
    {
      key: 'email',
      header: 'Contact',
      className: 'align-top',
      render: (_v: unknown, row: Coach) => (
        <div className="flex flex-col gap-1.5 py-0.5 min-w-0 max-w-[260px]">
          <p className="text-sm text-slate-800 break-all leading-snug">{row.email}</p>
          <p className="text-sm text-slate-600 tabular-nums leading-snug">{row.phone?.trim() ? row.phone : '—'}</p>
        </div>
      ),
    },
    { key: 'specialization', header: 'Specialization', render: (v: unknown) => (
      <span className="text-xs bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full">{v as string}</span>
    )},
    { key: 'availability', header: 'Availability', render: (v: unknown) => <span className="text-slate-500 text-xs">{v as string || '—'}</span> },
    { key: 'status', header: 'Status', render: (v: unknown) => <CoachStatusBadge status={v as CoachStatus} /> },
    {
      key: 'actions', header: 'Action', render: (_v: unknown, row: Coach) => (
        <div className="flex gap-1" onClick={e => e.stopPropagation()}>
          <button className="p-1.5 rounded-lg text-slate-400 hover:text-navy-700 hover:bg-slate-100 transition-colors" onClick={() => setDrawerCoach(row)}>
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button className="p-1.5 rounded-lg text-slate-400 hover:text-navy-700 hover:bg-slate-100 transition-colors" onClick={() => openEdit(row)}>
            <Edit className="w-3.5 h-3.5" />
          </button>
          <button className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => setDeleteConfirm(row)}>
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )
    },
  ];

  return (
    <div className="space-y-5">
      {/* Hero header — aligned with Schedule / Bookings / Members */}
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
        <div className="h-[3px]" style={{ background: 'linear-gradient(90deg, #b07d26 0%, #fdc425 50%, transparent 100%)' }} />
        <div className="flex items-center gap-0 px-7 py-6">
          <div className="flex min-w-0 flex-1 items-center gap-5">
            <div className="relative flex-shrink-0">
              <div className="absolute inset-0 rounded-2xl opacity-30 blur-md" style={{ backgroundColor: '#fdc425' }} />
              <div
                className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-yellow-200/60"
                style={{ background: 'linear-gradient(135deg, rgba(253,196,37,0.18) 0%, rgba(176,125,38,0.12) 100%)' }}
              >
                <Award className="h-7 w-7" style={{ color: '#b07d26' }} strokeWidth={2} />
              </div>
            </div>
            <div>
              <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.2em]" style={{ color: '#b07d26' }}>
                Coaching staff
              </p>
              <h1 className="font-display text-[24px] font-bold leading-none tracking-tight text-navy-900">
                Coaches
              </h1>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-400">
                  {MONTHS[heroMonth]} {heroYear}
                </span>
                <span className="text-slate-200">·</span>
                <span className="inline-flex items-center gap-1 rounded-full border border-navy-100 bg-navy-50 px-2 py-0.5 text-[11px] font-semibold text-navy-700">
                  {coaches.length} registered coaches
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-100 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {coachStats.active} active
                </span>
              </div>
            </div>
          </div>

          <div className="mx-6 hidden h-auto w-px flex-shrink-0 self-stretch bg-slate-100 lg:block" />

          <div className="hidden flex-shrink-0 items-center gap-2 lg:flex">
            <Button variant="gold" size="sm" icon={<Plus className="h-4 w-4" strokeWidth={2} />} onClick={openAdd}>
              Add Coach
            </Button>
          </div>

          <div className="flex flex-shrink-0 items-center gap-2 lg:hidden">
            <Button variant="gold" size="sm" icon={<Plus className="h-4 w-4" strokeWidth={2} />} onClick={openAdd}>
              Add Coach
            </Button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-100 shadow-card">
        <div className="p-4 border-b border-slate-100">
          <SearchAndFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search coaches by name or email..."
            filters={[
              { key: 'spec', label: 'Specialization', options: SPECIALIZATIONS.map(s => ({ value: s, label: s })), value: filterSpec, onChange: setFilterSpec },
              { key: 'status', label: 'All Statuses', options: STATUSES.map(s => ({ value: s, label: s })), value: filterStatus, onChange: setFilterStatus },
            ]}
          />
        </div>
        {filtered.length === 0 ? (
          <EmptyState title="No coaches found" action={{ label: 'Add Coach', onClick: openAdd, icon: <Plus className="w-4 h-4" /> }} />
        ) : (
          <DataTable
            columns={columns as never}
            data={filtered as never}
            keyField="coachId"
            onRowClick={row => setDrawerCoach(row as unknown as Coach)}
          />
        )}
      </div>

      {/* Add/Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editCoach ? 'Edit Coach' : 'Add New Coach'}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={handleSave}>
              {editCoach ? 'Save Changes' : 'Add Coach'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input label="First Name" required value={form.firstName || ''} onChange={e => setForm(p => ({ ...p, firstName: e.target.value }))} error={formErrors.firstName} />
            <Input label="Last Name" required value={form.lastName || ''} onChange={e => setForm(p => ({ ...p, lastName: e.target.value }))} error={formErrors.lastName} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Email" type="email" required value={form.email || ''} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} error={formErrors.email} />
            <Input label="Phone" type="tel" value={form.phone || ''} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Specialization" value={form.specialization || ''} onChange={e => setForm(p => ({ ...p, specialization: e.target.value as CoachSpecialization }))} options={SPECIALIZATIONS.map(s => ({ value: s, label: s }))} />
            <Select label="Status" value={form.status || ''} onChange={e => setForm(p => ({ ...p, status: e.target.value as CoachStatus }))} options={STATUSES.map(s => ({ value: s, label: s }))} />
          </div>
          <Input label="Availability" value={form.availability || ''} onChange={e => setForm(p => ({ ...p, availability: e.target.value }))} placeholder="e.g. Mon-Fri 09:00-17:00" disabled hint="Managed through coach availability scheduling APIs." />
          <Textarea label="Bio" value={form.bio || ''} onChange={e => setForm(p => ({ ...p, bio: e.target.value }))} placeholder="Brief coach bio..." />
          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">Certifications</p>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={certInput}
                onChange={e => setCertInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addCert())}
                placeholder="Add certification and press Enter"
                className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800/20"
              />
              <Button variant="outline" size="sm" onClick={addCert}>Add</Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {form.certifications?.map(cert => (
                <span key={cert} className="inline-flex items-center gap-1.5 text-xs bg-navy-50 text-navy-700 border border-navy-100 px-2.5 py-1 rounded-full">
                  <Award className="w-3 h-3" />{cert}
                  <button type="button" onClick={() => removeCert(cert)} className="text-navy-400 hover:text-navy-700">×</button>
                </span>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
        title="Delete Coach"
        message={`Delete "${deleteConfirm?.fullName}" from the coaching team?`}
        confirmLabel="Delete"
        danger
        loading={deleting}
      />

      {/* Coach Detail Drawer */}
      <Drawer
        isOpen={!!drawerCoach}
        onClose={() => setDrawerCoach(null)}
        title={drawerCoach?.fullName || ''}
        subtitle={drawerCoach?.specialization}
        footer={
          <Button variant="outline" size="sm" icon={<Edit className="w-4 h-4" />} onClick={() => { setDrawerCoach(null); openEdit(drawerCoach!); }}>
            Edit Coach
          </Button>
        }
      >
        {drawerCoach && (
          <div className="space-y-5">
            {/* Profile */}
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-navy-100 rounded-full flex items-center justify-center flex-shrink-0">
                <span className="text-xl font-bold text-navy-700">{drawerCoach.firstName[0]}</span>
              </div>
              <div>
                <p className="text-base font-semibold text-navy-900">{drawerCoach.fullName}</p>
                <p className="text-sm text-slate-500">{drawerCoach.email}</p>
                <div className="mt-1">
                  <CoachStatusBadge status={drawerCoach.status} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Phone', value: drawerCoach.phone || '—' },
                { label: 'Joined', value: formatDate(drawerCoach.joinedAt) },
                { label: 'Availability', value: drawerCoach.availability || '—' },
                { label: 'Sessions', value: drawerCoach.sessions.length },
              ].map(s => (
                <div key={s.label} className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-400 mb-0.5">{s.label}</p>
                  <p className="text-sm font-semibold text-navy-800">{s.value}</p>
                </div>
              ))}
            </div>

            {drawerCoach.bio && (
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Bio</p>
                <p className="text-sm text-slate-600">{drawerCoach.bio}</p>
              </div>
            )}

            {drawerCoach.certifications.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Certifications</p>
                <div className="flex flex-wrap gap-1.5">
                  {drawerCoach.certifications.map(cert => (
                    <span key={cert} className="inline-flex items-center gap-1 text-xs bg-gold-50 text-gold-700 border border-gold-200 px-2.5 py-1 rounded-full">
                      <Award className="w-3 h-3" />{cert}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {drawerCoach.sessions.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Assigned Sessions</p>
                {drawerCoach.sessions.map((s, i) => (
                  <div key={i} className="p-2.5 bg-slate-50 rounded-lg text-sm mb-1.5">
                    <p className="font-medium text-slate-700">{s.memberName}</p>
                    <p className="text-xs text-slate-400">{formatDate(s.date)} at {s.time} · {s.courtName}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
};
