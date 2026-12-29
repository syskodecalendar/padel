import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Eye, Pencil as Edit, Trash2, Shield, UserCheck, UserX, Download } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/ui/Button';
import { StatCard } from '../../components/ui/Card';
import { SearchAndFilterBar } from '../../components/ui/SearchAndFilterBar';
import { DataTable } from '../../components/ui/DataTable';
import { Modal, ConfirmDialog } from '../../components/ui/Modal';
import { Drawer } from '../../components/ui/Drawer';
import { Input } from '../../components/ui/Input';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { formatDate } from '../../utils/formatters';
import { adminApi } from '../../api/client';
import {
  ADMIN_PAGE_DEFS,
  REPORT_SCOPE_DEFS,
  labelsToPageKeys,
  normalizeReportScopes,
  pageKeysToLabels,
  normalizeAdminPageKeys,
  type ReportScopeKey,
} from '../../constants/adminAccess';

type AdminStatus = 'Active' | 'Inactive';
type AdminRole = string;

const PAGE_LABELS = ADMIN_PAGE_DEFS.map((d) => d.label);

interface AdminUser {
  adminId: string;
  fullName: string;
  email: string;
  phone: string;
  roleLabel: string;
  status: AdminStatus;
  permissionKeys: string[] | null;
  reportScopes: ReportScopeKey[];
  createdAt: string;
  lastLogin?: string;
}

const STATUSES: AdminStatus[] = ['Active', 'Inactive'];
const ROLES: AdminRole[] = ['Super Admin', 'Admin', 'Support'];

const emptyForm = () => ({
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
  newPassword: '',
  confirmNewPassword: '',
  role: 'Admin' as AdminRole,
  status: 'Active' as AdminStatus,
  permissions: ['Dashboard', 'Bookings'] as string[],
  reportScopes: [] as ReportScopeKey[],
});

export const AdminManagementPage: React.FC = () => {
  const { t } = useTranslation(['admin', 'common', 'nav']);

  const { showToast } = useToast();

  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editAdmin, setEditAdmin] = useState<AdminUser | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [drawerAdmin, setDrawerAdmin] = useState<AdminUser | null>(null);

  useEffect(() => {
    adminApi.getAdmins()
      .then((rows: unknown) => {
        if (!Array.isArray(rows)) return;
        setAdmins(rows.map((row: unknown): AdminUser => {
          const r = row as Record<string, unknown>;
          const keysRaw = r.permissions;
          const permissionKeys =
            keysRaw == null ? null : normalizeAdminPageKeys(keysRaw as unknown);
          return {
            adminId: String(r.id ?? ''),
            fullName: String(r.fullName ?? ''),
            email: String(r.email ?? ''),
            phone: String(r.phone ?? ''),
            roleLabel: String(r.roleLabel ?? 'Admin'),
            status: r.status === 'INACTIVE' ? 'Inactive' : 'Active',
            permissionKeys,
            reportScopes: normalizeReportScopes(r.scopes),
            createdAt: String(r.createdAt).slice(0, 10),
            lastLogin: r.lastLoginAt ? String(r.lastLoginAt).slice(0, 10) : undefined,
          };
        }));
      })
      .catch(() => undefined);
  }, []);

  const stats = useMemo(() => ({
    total: admins.length,
    active: admins.filter(a => a.status === 'Active').length,
    inactive: admins.filter(a => a.status === 'Inactive').length,
    superAdmins: admins.filter(a => a.roleLabel === 'Super Admin').length,
  }), [admins]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return admins.filter(a => {
      if (q && !a.fullName.toLowerCase().includes(q) && !a.email.toLowerCase().includes(q) && !a.adminId.toLowerCase().includes(q)) return false;
      if (filterStatus && a.status !== filterStatus) return false;
      if (filterRole && a.roleLabel !== filterRole) return false;
      return true;
    });
  }, [admins, search, filterStatus, filterRole]);

  const exportFilteredAdmins = () => {
    const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Admin ID', 'Full Name', 'Email', 'Phone', 'Role', 'Status', 'Permissions', 'Created At', 'Last Login'],
      ...filtered.map(a => [a.adminId, a.fullName, a.email, a.phone, a.roleLabel, a.status, (a.permissionKeys ? pageKeysToLabels(a.permissionKeys).join(' | ') : 'All pages'), a.createdAt, a.lastLogin ?? '']),
    ];
    const csv = rows.map(r => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `admins-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast({ type: 'success', title: 'Export ready', message: `${filtered.length} admin${filtered.length === 1 ? '' : 's'} exported.` });
  };

  const openAdd = () => {
    setEditAdmin(null);
    setForm(emptyForm());
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (admin: AdminUser) => {
    setEditAdmin(admin);
    setForm({
      fullName: admin.fullName,
      email: admin.email,
      phone: admin.phone,
      password: '',
      confirmPassword: '',
      newPassword: '',
      confirmNewPassword: '',
      role: (ROLES.includes(admin.roleLabel as AdminRole) ? admin.roleLabel : 'Admin') as AdminRole,
      status: admin.status,
      permissions:
        admin.permissionKeys == null
          ? PAGE_LABELS.slice()
          : pageKeysToLabels(admin.permissionKeys),
      reportScopes: admin.reportScopes ?? [],
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const togglePermission = (permission: string) => {
    setForm(prev => ({
      ...prev,
      permissions: prev.permissions.includes(permission)
        ? prev.permissions.filter(p => p !== permission)
        : [...prev.permissions, permission],
    }));
  };

  const toggleReportScope = (scope: ReportScopeKey) => {
    setForm(prev => ({
      ...prev,
      reportScopes: prev.reportScopes.includes(scope)
        ? prev.reportScopes.filter(s => s !== scope)
        : [...prev.reportScopes, scope],
    }));
  };

  const reportsPageEnabled = form.permissions.includes('Reports');

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.fullName.trim()) errs.fullName = 'Full name is required.';
    if (!form.email.trim()) errs.email = 'Email is required.';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'Invalid email address.';
    if (form.permissions.length === 0) errs.permissions = 'Select at least one page visibility permission.';
    if (!editAdmin) {
      if (!form.password || form.password.length < 8) errs.password = 'Password must be at least 8 characters.';
      if (form.password !== form.confirmPassword) errs.confirmPassword = 'Passwords do not match.';
    } else {
      if (form.newPassword || form.confirmNewPassword) {
        if (form.newPassword.length < 8) errs.newPassword = 'Password must be at least 8 characters.';
        if (form.newPassword !== form.confirmNewPassword) errs.confirmNewPassword = 'Passwords do not match.';
      }
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      if (editAdmin) {
        const payload: Record<string, unknown> = {
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          status: form.status === 'Active' ? 'ACTIVE' : 'INACTIVE',
          permissions: labelsToPageKeys(form.permissions),
          scopes: reportsPageEnabled ? form.reportScopes : [],
          roleLabel: form.role,
        };
        if (form.newPassword) payload.password = form.newPassword;
        await adminApi.updateAdmin(editAdmin.adminId, payload);
        const keys = labelsToPageKeys(form.permissions);
        setAdmins(prev => prev.map(a => a.adminId === editAdmin.adminId ? {
          ...a,
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          status: form.status,
          roleLabel: form.role,
          permissionKeys: keys,
          reportScopes: reportsPageEnabled ? form.reportScopes : [],
        } : a));
        showToast({ type: 'success', title: 'Admin updated' });
      } else {
        const created = await adminApi.createAdmin({
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          password: form.password,
          status: form.status === 'Active' ? 'ACTIVE' : 'INACTIVE',
          permissions: labelsToPageKeys(form.permissions),
          scopes: reportsPageEnabled ? form.reportScopes : [],
          roleLabel: form.role,
        }) as Record<string, unknown>;
        const keysNorm = normalizeAdminPageKeys(created.permissions ?? []);
        const newAdmin: AdminUser = {
          adminId: String(created.id ?? ''),
          fullName: String(created.fullName ?? form.fullName.trim()),
          email: String(created.email ?? form.email.trim()),
          phone: String(created.phone ?? form.phone.trim()),
          roleLabel: String(created.roleLabel ?? form.role),
          status: form.status,
          permissionKeys: keysNorm.length ? keysNorm : null,
          reportScopes: reportsPageEnabled ? form.reportScopes : [],
          createdAt: String(created.createdAt ?? new Date().toISOString()).slice(0, 10),
          lastLogin: undefined,
        };
        setAdmins(prev => [newAdmin, ...prev]);
        showToast({ type: 'success', title: 'Admin added', message: newAdmin.fullName });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to save admin', message });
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
      await adminApi.deactivateAdmin(deleteConfirm.adminId);
      setAdmins(prev => prev.map(a => a.adminId === deleteConfirm.adminId ? { ...a, status: 'Inactive' } : a));
      showToast({ type: 'success', title: 'Admin deactivated' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to remove admin', message });
    }
    setDeleting(false);
    setDeleteConfirm(null);
    if (drawerAdmin?.adminId === deleteConfirm.adminId) {
      setDrawerAdmin(prev => prev ? { ...prev, status: 'Inactive' } : null);
    }
  };

  const columns = [
    { key: 'adminId', header: 'ID', render: (v: unknown) => <span className="font-mono text-xs text-slate-400">{v as string}</span> },
    { key: 'fullName', header: 'Admin', render: (v: unknown) => <span className="font-medium">{v as string}</span>, sortable: true },
    {
      key: 'email',
      header: 'Contact',
      render: (_v: unknown, row: AdminUser) => (
        <div className="py-0.5">
          <p className="text-sm text-slate-800 break-all">{row.email}</p>
          <p className="text-sm text-slate-500">{row.phone || '—'}</p>
        </div>
      ),
    },
    { key: 'roleLabel', header: 'Role', render: (v: unknown) => <Badge label={v as string} className="bg-blue-100 text-blue-700" /> },
    {
      key: 'permissionKeys',
      header: 'Visible Pages',
      render: (_v: unknown, row: AdminUser) => (
        <span className="text-sm text-slate-600">
          {row.permissionKeys == null ? 'All' : row.permissionKeys.length}
        </span>
      ),
    },
    { key: 'status', header: 'Status', render: (v: unknown) => <Badge label={v as string} className={v === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'} /> },
    {
      key: 'actions',
      header: 'Action',
      render: (_v: unknown, row: AdminUser) => (
        <div className="flex gap-1" onClick={e => e.stopPropagation()}>
          <button className="p-1.5 rounded-lg text-slate-400 hover:text-navy-700 hover:bg-slate-100 transition-colors" onClick={() => setDrawerAdmin(row)}>
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button className="p-1.5 rounded-lg text-slate-400 hover:text-navy-700 hover:bg-slate-100 transition-colors" onClick={() => openEdit(row)}>
            <Edit className="w-3.5 h-3.5" />
          </button>
          <button className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => setDeleteConfirm(row)}>
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
        <div className="h-[3px]" style={{ background: 'linear-gradient(90deg, #b07d26 0%, #fdc425 50%, transparent 100%)' }} />
        <div className="flex items-center gap-0 px-7 py-6">
          <div className="flex min-w-0 flex-1 items-center gap-5">
            <div className="relative flex-shrink-0">
              <div className="absolute inset-0 rounded-2xl opacity-30 blur-md" style={{ backgroundColor: '#fdc425' }} />
              <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-yellow-200/60" style={{ background: 'linear-gradient(135deg, rgba(253,196,37,0.18) 0%, rgba(176,125,38,0.12) 100%)' }}>
                <Shield className="h-7 w-7" style={{ color: '#b07d26' }} strokeWidth={2} />
              </div>
            </div>
            <div>
              <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.2em]" style={{ color: '#b07d26' }}>Admin Management</p>
              <h1 className="font-display text-[24px] font-bold leading-none tracking-tight text-navy-900">Admins</h1>
            </div>
          </div>
          <div className="mx-6 hidden h-auto w-px flex-shrink-0 self-stretch bg-slate-100 lg:block" />
          <div className="hidden flex-shrink-0 items-center gap-2 lg:flex">
            <Button variant="gold" size="sm" icon={<Plus className="h-4 w-4" />} onClick={openAdd}>Add Admin</Button>
          </div>
          <div className="flex flex-shrink-0 items-center gap-2 lg:hidden">
            <Button variant="gold" size="sm" icon={<Plus className="h-4 w-4" />} onClick={openAdd}>Add Admin</Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard title="Total Admins" value={stats.total} icon={<Shield className="w-5 h-5 text-navy-700" />} iconBg="bg-navy-100" />
        <StatCard title="Active Admins" value={stats.active} icon={<UserCheck className="w-5 h-5 text-emerald-600" />} iconBg="bg-emerald-100" />
        <StatCard title="Inactive Admins" value={stats.inactive} icon={<UserX className="w-5 h-5 text-slate-500" />} iconBg="bg-slate-100" />
      </div>

      <div className="bg-white rounded-xl border border-slate-100 shadow-card">
        <div className="p-4 border-b border-slate-100">
          <SearchAndFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search by name, email or ID..."
            filters={[
              { key: 'status', label: 'All Statuses', options: STATUSES.map(s => ({ value: s, label: s })), value: filterStatus, onChange: setFilterStatus },
              { key: 'role', label: 'All Roles', options: ROLES.map(r => ({ value: r, label: r })), value: filterRole, onChange: setFilterRole },
            ]}
            rightContent={(
              <button
                type="button"
                onClick={exportFilteredAdmins}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 hover:border-slate-300 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export
              </button>
            )}
          />
        </div>
        {filtered.length === 0 ? (
          <EmptyState title="No admins found" action={{ label: 'Add Admin', onClick: openAdd, icon: <Plus className="w-4 h-4" /> }} />
        ) : (
          <DataTable
            columns={columns as never}
            data={filtered as never}
            keyField="adminId"
            onRowClick={row => setDrawerAdmin(row as unknown as AdminUser)}
          />
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editAdmin ? 'Edit Admin' : 'Add New Admin'}
        subtitle="Control page visibility permissions for this admin."
        size="lg"
        footer={(
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={handleSave}>
              {editAdmin ? 'Save Changes' : 'Add Admin'}
            </Button>
          </>
        )}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Full Name" required placeholder="Enter full name" value={form.fullName} onChange={e => setForm(p => ({ ...p, fullName: e.target.value }))} error={formErrors.fullName} />
            <Input label="Email" type="email" required placeholder="admin@company.com" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} error={formErrors.email} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Phone" placeholder="+973 …" value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} />
            <div className="flex flex-col gap-1">
              <label htmlFor="admin-role-select" className="text-sm font-medium text-slate-700">Role label</label>
              <select
                id="admin-role-select"
                value={form.role}
                onChange={e => setForm(p => ({ ...p, role: e.target.value as AdminRole }))}
                className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm text-navy-900 focus:outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 transition-all"
              >
                {ROLES.map(r => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>
          {!editAdmin ? (
            <div className="grid grid-cols-2 gap-3">
              <Input label="Password" type="password" required placeholder="Min. 8 characters" value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} error={formErrors.password} autoComplete="new-password" />
              <Input label="Confirm password" type="password" required placeholder="Repeat password" value={form.confirmPassword} onChange={e => setForm(p => ({ ...p, confirmPassword: e.target.value }))} error={formErrors.confirmPassword} autoComplete="new-password" />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Input label="New password (optional)" type="password" placeholder="Leave blank to keep current" value={form.newPassword} onChange={e => setForm(p => ({ ...p, newPassword: e.target.value }))} error={formErrors.newPassword} autoComplete="new-password" />
              <Input label="Confirm new password" type="password" placeholder="Repeat new password" value={form.confirmNewPassword} onChange={e => setForm(p => ({ ...p, confirmNewPassword: e.target.value }))} error={formErrors.confirmNewPassword} autoComplete="new-password" />
            </div>
          )}
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-slate-700">Status</label>
            <div className="flex items-center gap-2">
              {STATUSES.map(status => {
                const active = form.status === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setForm(p => ({ ...p, status }))}
                    className={`h-9 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                      active
                        ? status === 'Active'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-100 border-slate-300 text-slate-700'
                        : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {status}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 mb-2">Page Visibility Permissions</p>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              {PAGE_LABELS.map(page => (
                <label key={page} className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.permissions.includes(page)}
                    onChange={() => togglePermission(page)}
                    className="h-4 w-4 rounded border-slate-300 text-navy-900 focus:ring-navy-900/20"
                  />
                  <span>{page}</span>
                </label>
              ))}
            </div>
            {formErrors.permissions && <p className="mt-1 text-xs text-red-500">{formErrors.permissions}</p>}
          </div>

          {reportsPageEnabled && (
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 mb-2">Report capabilities</p>
              <p className="text-xs text-slate-500 mb-2">Optional. Without financial or export scopes, revenue/payments and Excel export stay hidden.</p>
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                {REPORT_SCOPE_DEFS.map(({ key, label }) => (
                  <label key={key} className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.reportScopes.includes(key)}
                      onChange={() => toggleReportScope(key)}
                      className="h-4 w-4 rounded border-slate-300 text-navy-900 focus:ring-navy-900/20"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
        title="Remove Admin"
        message={`Remove admin access for "${deleteConfirm?.fullName}"?`}
        confirmLabel="Remove"
        danger
        loading={deleting}
      />

      <Drawer
        isOpen={!!drawerAdmin}
        onClose={() => setDrawerAdmin(null)}
        title={drawerAdmin?.fullName || ''}
        subtitle={drawerAdmin ? <Badge label={`${drawerAdmin.roleLabel} · ${drawerAdmin.status}`} className={drawerAdmin.status === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'} /> : undefined}
        width="max-w-2xl"
      >
        {drawerAdmin && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-400 mb-1">Email</p>
                <p className="text-sm font-semibold text-navy-800 break-all">{drawerAdmin.email}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-400 mb-1">Phone</p>
                <p className="text-sm font-semibold text-navy-800">{drawerAdmin.phone || '—'}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-400 mb-1">Created</p>
                <p className="text-sm font-semibold text-navy-800">{formatDate(drawerAdmin.createdAt)}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-400 mb-1">Last Login</p>
                <p className="text-sm font-semibold text-navy-800">{drawerAdmin.lastLogin ? formatDate(drawerAdmin.lastLogin) : '—'}</p>
              </div>
            </div>

            {drawerAdmin.permissionKeys != null && drawerAdmin.reportScopes.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Report capabilities</p>
                <div className="flex flex-wrap gap-1.5">
                  {drawerAdmin.reportScopes.map(s => {
                    const label = REPORT_SCOPE_DEFS.find(d => d.key === s)?.label ?? s;
                    return (
                      <span key={s} className="text-xs bg-amber-50 text-amber-900 border border-amber-100 px-2.5 py-1 rounded-full">{label}</span>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Visible Pages</p>
              <div className="flex flex-wrap gap-1.5">
                {drawerAdmin.permissionKeys == null ? (
                  <span className="text-xs text-slate-500">All pages (super admin)</span>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {pageKeysToLabels(drawerAdmin.permissionKeys).map(p => (
                      <span key={p} className="text-xs bg-navy-50 text-navy-700 border border-navy-100 px-2.5 py-1 rounded-full">{p}</span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <Button variant="outline" size="sm" icon={<Edit className="w-4 h-4" />} onClick={() => { setDrawerAdmin(null); openEdit(drawerAdmin); }} className="flex-1">Edit Admin</Button>
              <Button variant="danger" size="sm" icon={<Trash2 className="w-4 h-4" />} onClick={() => setDeleteConfirm(drawerAdmin)}>Remove</Button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
