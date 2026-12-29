import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Eye, Pencil as Edit, Trash2, Users, UserCheck, UserX, UserPlus, Download } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/ui/Button';
import { StatCard } from '../../components/ui/Card';
import { SearchAndFilterBar } from '../../components/ui/SearchAndFilterBar';
import { MemberStatusBadge, PaymentStatusBadge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal, ConfirmDialog } from '../../components/ui/Modal';
import { Drawer } from '../../components/ui/Drawer';
import { Input, Select } from '../../components/ui/Input';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatCurrency, formatDate } from '../../utils/formatters';
import type { Member, MemberStatus, AccountRole } from '../../types';
import { adminApi } from '../../api/client';

const STATUSES: MemberStatus[] = ['Active', 'Inactive', 'Suspended'];

function formatAccountRole(role: AccountRole): string {
  if (role === 'CLUB_ADMIN') return 'Club Admin';
  if (role === 'GUEST') return 'Guest';
  return 'Member';
}

function memberStatusToApi(status: MemberStatus | undefined): string {
  if (status === 'Inactive') return 'INACTIVE';
  if (status === 'Suspended') return 'SUSPENDED';
  return 'ACTIVE';
}

const emptyForm = (): Partial<Member> => ({
  firstName: '', lastName: '', email: '', phone: '',
  status: 'Active',
});

export const MembersPage: React.FC = () => {
  const { t } = useTranslation(['members', 'common', 'nav']);

  const { members, bookings, payments, refreshMembers } = useAppData();
  const { showToast } = useToast();

  useEffect(() => {
    void refreshMembers().catch(() => undefined);
  }, [refreshMembers]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editMember, setEditMember] = useState<Member | null>(null);
  const [form, setForm] = useState<Partial<Member>>(emptyForm());
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [drawerMember, setDrawerMember] = useState<Member | null>(null);

  const thisMonth = '2026-05';
  const stats = useMemo(() => ({
    total: members.length,
    active: members.filter(m => m.status === 'Active').length,
    inactive: members.filter(m => m.status !== 'Active').length,
    newThisMonth: members.filter(m => m.joinedAt?.startsWith(thisMonth)).length,
  }), [members]);

  const filtered = useMemo(() => {
    return members.filter(m => {
      const q = search.toLowerCase();
      if (q && !m.fullName.toLowerCase().includes(q) && !m.email.toLowerCase().includes(q) && !m.memberId.toLowerCase().includes(q)) return false;
      if (filterStatus && m.status !== filterStatus) return false;
      return true;
    });
  }, [members, search, filterStatus]);

  const exportFilteredUsers = () => {
    const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Member ID', 'Full Name', 'Email', 'Phone', 'Membership', 'Status', 'Joined At', 'Total Bookings', 'Total Spent (BHD)'],
      ...filtered.map(m => [
        m.memberId,
        m.fullName,
        m.email,
        m.phone,
        m.membershipType,
        m.status,
        m.joinedAt,
        m.totalBookings,
        m.totalSpent,
      ]),
    ];
    const csv = rows.map(r => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `users-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast({ type: 'success', title: 'Export ready', message: `${filtered.length} user${filtered.length === 1 ? '' : 's'} exported.` });
  };

  const openAdd = () => { setEditMember(null); setForm(emptyForm()); setFormErrors({}); setModalOpen(true); };
  const openEdit = (m: Member) => { setEditMember(m); setForm({ ...m }); setFormErrors({}); setModalOpen(true); };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.firstName?.trim()) errs.firstName = 'First name is required.';
    if (!form.lastName?.trim()) errs.lastName = 'Last name is required.';
    if (!form.email?.trim()) errs.email = 'Email is required.';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'Invalid email address.';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    const fullName = `${form.firstName} ${form.lastName}`.trim();
    try {
      if (editMember) {
        await adminApi.updateMember(editMember.memberId, {
          fullName,
          email: form.email,
          phone: form.phone,
          status: memberStatusToApi(form.status as MemberStatus)
        });
        showToast({ type: 'success', title: 'Member updated' });
      } else {
        await adminApi.createMember({
          fullName,
          email: form.email,
          phone: form.phone,
          status: memberStatusToApi(form.status as MemberStatus)
        });
        showToast({ type: 'success', title: 'Member added', message: fullName });
      }
      await refreshMembers();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to save member', message });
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
      await adminApi.deleteMember(deleteConfirm.memberId);
      await refreshMembers();
      showToast({ type: 'success', title: 'Member deleted' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to delete member', message });
      setDeleting(false);
      return;
    }
    setDeleting(false);
    setDeleteConfirm(null);
    if (drawerMember?.memberId === deleteConfirm.memberId) setDrawerMember(null);
  };

  const memberBookings = drawerMember ? bookings.filter(b => b.memberId === drawerMember.memberId) : [];
  const memberPayments = drawerMember ? payments.filter(p => memberBookings.some(b => b.bookingId === p.bookingId)) : [];

  const columns = [
    { key: 'fullName', header: 'Full Name', render: (v: unknown) => <span className="font-medium">{v as string}</span>, sortable: true },
    {
      key: 'accountRole',
      header: 'Role',
      render: (v: unknown) => (
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          {formatAccountRole(v as AccountRole)}
        </span>
      ),
      sortable: true,
    },
    {
      key: 'email',
      header: 'Contact',
      className: 'align-top',
      render: (_v: unknown, row: Member) => (
        <div className="flex flex-col gap-1.5 py-0.5 min-w-0 max-w-[260px]">
          <p className="text-sm text-slate-800 break-all leading-snug">{row.email}</p>
          <p className="text-sm text-slate-600 tabular-nums leading-snug">{row.phone?.trim() ? row.phone : '—'}</p>
        </div>
      ),
    },
    { key: 'totalBookings', header: 'Bookings', render: (v: unknown) => <span className="font-medium">{v as number}</span>, sortable: true },
    { key: 'lastBooking', header: 'Last Booking', render: (v: unknown) => v ? formatDate(v as string) : <span className="text-slate-300">—</span> },
    { key: 'status', header: 'Status', render: (v: unknown) => <MemberStatusBadge status={v as MemberStatus} /> },
    {
      key: 'actions', header: 'Action', render: (_v: unknown, row: Member) => (
        <div className="flex gap-1" onClick={e => e.stopPropagation()}>
          <button className="p-1.5 rounded-lg text-slate-400 hover:text-navy-700 hover:bg-slate-100 transition-colors" onClick={() => setDrawerMember(row)}>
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
      {/* Hero header — aligned with Schedule / Bookings */}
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
                <Users className="h-7 w-7" style={{ color: '#b07d26' }} strokeWidth={2} />
              </div>
            </div>
            <div>
              <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.2em]" style={{ color: '#b07d26' }}>
                {t('eyebrow')}
              </p>
              <h1 className="font-display text-[24px] font-bold leading-none tracking-tight text-navy-900">
                {t('title')}
              </h1>
            </div>
          </div>

          {/* Add User — hidden until admin user creation is supported
          <div className="mx-6 hidden h-auto w-px flex-shrink-0 self-stretch bg-slate-100 lg:block" />

          <div className="hidden flex-shrink-0 items-center gap-2 lg:flex">
            <Button variant="gold" size="sm" icon={<Plus className="h-4 w-4" strokeWidth={2} />} onClick={openAdd}>
              Add User
            </Button>
          </div>

          <div className="flex flex-shrink-0 items-center gap-2 lg:hidden">
            <Button variant="gold" size="sm" icon={<Plus className="h-4 w-4" strokeWidth={2} />} onClick={openAdd}>
              Add User
            </Button>
          </div>
          */}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Users" value={stats.total} icon={<Users className="w-5 h-5 text-navy-700" />} iconBg="bg-navy-100" />
        <StatCard title="Active Users" value={stats.active} icon={<UserCheck className="w-5 h-5 text-emerald-600" />} iconBg="bg-emerald-100" />
        <StatCard title="Inactive / Suspended" value={stats.inactive} icon={<UserX className="w-5 h-5 text-red-500" />} iconBg="bg-red-100" />
        <StatCard title="New This Month" value={stats.newThisMonth} icon={<UserPlus className="w-5 h-5 text-blue-600" />} iconBg="bg-blue-100" />
      </div>

      <div className="bg-white rounded-xl border border-slate-100 shadow-card">
        <div className="p-4 border-b border-slate-100">
          <SearchAndFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search by name, email or ID..."
            filters={[
              { key: 'status', label: 'All Statuses', options: STATUSES.map(s => ({ value: s, label: s })), value: filterStatus, onChange: setFilterStatus },
            ]}
            rightContent={(
              <button
                type="button"
                onClick={exportFilteredUsers}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 hover:border-slate-300 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export
              </button>
            )}
          />
        </div>
        {filtered.length === 0 ? (
          <EmptyState title="No users found" action={{ label: 'Add User', onClick: openAdd, icon: <Plus className="w-4 h-4" /> }} />
        ) : (
          <DataTable
            columns={columns as never}
            data={filtered as never}
            keyField="memberId"
            onRowClick={row => setDrawerMember(row as unknown as Member)}
          />
        )}
      </div>

      {/* Add/Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editMember ? 'Edit User' : 'Add New User'}
        subtitle={editMember
          ? `Update contact details for ${editMember.fullName}.`
          : 'Register a user with contact information.'}
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={handleSave}>
              {editMember ? 'Save Changes' : 'Add User'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input label="First Name" required value={form.firstName || ''} onChange={e => setForm(p => ({ ...p, firstName: e.target.value }))} error={formErrors.firstName} />
            <Input label="Last Name" required value={form.lastName || ''} onChange={e => setForm(p => ({ ...p, lastName: e.target.value }))} error={formErrors.lastName} />
          </div>
          <Input label="Email" type="email" required value={form.email || ''} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} error={formErrors.email} />
          <Input label="Phone" type="tel" value={form.phone || ''} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} />
          <Select
            label="Status"
            value={form.status || ''}
            onChange={e => setForm(p => ({ ...p, status: e.target.value as MemberStatus }))}
            options={STATUSES.map(s => ({ value: s, label: s }))}
          />
        </div>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
        title="Delete Member"
        message={`Delete "${deleteConfirm?.fullName}"? All associated data will remain but this member will be removed.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
      />

      {/* Member Detail Drawer */}
      <Drawer
        isOpen={!!drawerMember}
        onClose={() => setDrawerMember(null)}
        title={drawerMember?.fullName || ''}
        footer={
          <Button variant="outline" size="sm" icon={<Edit className="w-4 h-4" />} onClick={() => { setDrawerMember(null); openEdit(drawerMember!); }}>
            Edit Member
          </Button>
        }
      >
        {drawerMember && (
          <div className="space-y-5">
            {/* Profile summary */}
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-navy-100 rounded-full flex items-center justify-center flex-shrink-0">
                <span className="text-xl font-bold text-navy-700">{drawerMember.firstName[0]}</span>
              </div>
              <div>
                <p className="text-base font-semibold text-navy-900">{drawerMember.fullName}</p>
                <p className="text-sm text-slate-500">{drawerMember.email}</p>
                <div className="flex items-center gap-2 mt-1">
                  <MemberStatusBadge status={drawerMember.status} />
                </div>
              </div>
            </div>

            {/* Contact */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Phone', value: drawerMember.phone || '—' },
                { label: 'Member Since', value: formatDate(drawerMember.joinedAt) },
                { label: 'Total Bookings', value: drawerMember.totalBookings },
                { label: 'Total Spent', value: formatCurrency(drawerMember.totalSpent) },
              ].map(s => (
                <div key={s.label} className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-400 mb-0.5">{s.label}</p>
                  <p className="text-sm font-semibold text-navy-800">{s.value}</p>
                </div>
              ))}
            </div>

            {/* Booking history */}
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Recent Bookings</p>
              {memberBookings.length === 0 ? (
                <p className="text-xs text-slate-400">No bookings yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {memberBookings.slice(0, 5).map(b => (
                    <div key={b.bookingId} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg text-sm">
                      <div>
                        <p className="font-medium text-slate-700">{b.courtName}</p>
                        <p className="text-xs text-slate-400">{formatDate(b.date)} · {b.startTime}–{b.endTime}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-slate-700">{formatCurrency(b.totalAmount)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Related Payments</p>
              {memberPayments.length === 0 ? (
                <p className="text-xs text-slate-400">No payments linked to bookings yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {memberPayments.slice(0, 5).map(p => (
                    <div key={p.paymentId} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg text-sm gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-slate-500 truncate">{p.paymentId}</p>
                        <p className="text-xs text-slate-400">{p.method}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1 flex-shrink-0">
                        <p className="font-medium text-slate-700">{formatCurrency(p.amount)}</p>
                        <PaymentStatusBadge status={p.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
