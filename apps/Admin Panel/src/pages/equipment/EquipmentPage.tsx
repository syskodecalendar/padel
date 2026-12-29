import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil as Edit, Trash2, AlertTriangle, Package, CheckCircle, Activity, AlertCircle, Eye } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { StatCard } from '../../components/ui/Card';
import { SearchAndFilterBar } from '../../components/ui/SearchAndFilterBar';
import { EquipmentStatusBadge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal, ConfirmDialog } from '../../components/ui/Modal';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatCurrency } from '../../utils/formatters';
import type { Equipment, EquipmentStatus, EquipmentCondition } from '../../types';
import { adminApi } from '../../api/client';
import {
  ALLOWED_IMAGE_ACCEPT,
  formatMaxUploadSize,
  prepareImageUpload,
  validateImageFile,
} from '../../utils/fileUpload';

const STATUSES: EquipmentStatus[] = ['Active', 'Inactive'];

const CONDITIONS: EquipmentCondition[] = ['Excellent', 'Good', 'Fair', 'Poor'];

const conditionLabelClass: Record<EquipmentCondition, string> = {
  Excellent: 'text-emerald-600 font-medium',
  Good: 'text-blue-600 font-medium',
  Fair: 'text-amber-600 font-medium',
  Poor: 'text-red-500 font-medium',
};

const emptyForm = (): Partial<Equipment> => ({
  name: '', code: '', quantity: 1,
  sessionRate: 5, rentEnabled: true, saleEnabled: false, salePackSize: 1, salePackPrice: 0,
  currencyCode: 'BHD', condition: 'Good', status: 'Active',
  lowStockThreshold: 2,
  notes: '',
});

export const EquipmentPage: React.FC = () => {
  const { t } = useTranslation(['equipment', 'common', 'nav']);

  const { equipment, refreshEquipment } = useAppData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState<Equipment | null>(null);
  const [form, setForm] = useState<Partial<Equipment>>(emptyForm());
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<Equipment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [viewItem, setViewItem] = useState<Equipment | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);

  useEffect(() => {
    void refreshEquipment();
  }, [refreshEquipment]);

  const stats = useMemo(() => ({
    total: equipment.length,
    inUse: equipment.reduce((s, e) => s + e.inUse, 0),
    available: equipment.reduce((s, e) => s + e.available, 0),
    lowStock: equipment.filter(e => e.available <= e.lowStockThreshold).length,
  }), [equipment]);

  const filtered = useMemo(() => {
    return equipment.filter(e => {
      const q = search.toLowerCase();
      if (q && !e.name.toLowerCase().includes(q)) return false;
      if (filterStatus && e.status !== filterStatus) return false;
      return true;
    });
  }, [equipment, search, filterStatus]);

  const openAdd = () => { setEditItem(null); setForm(emptyForm()); setImageFile(null); setFormErrors({}); setModalOpen(true); };
  const openEdit = (e: Equipment) => { setEditItem(e); setForm({ ...e }); setImageFile(null); setFormErrors({}); setModalOpen(true); };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.name?.trim()) errs.name = 'Name is required.';
    if (!form.quantity || form.quantity < 1) errs.quantity = 'Quantity must be at least 1.';
    if (form.sessionRate === undefined || form.sessionRate < 0) errs.sessionRate = t('errorSessionRate');
    if (form.saleEnabled) {
      if (!form.salePackSize || form.salePackSize < 1) errs.salePackSize = t('errorPackSize');
      if (form.salePackPrice === undefined || form.salePackPrice < 0) errs.salePackPrice = t('errorPackPrice');
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const imagePayload = imageFile ? await prepareImageUpload(imageFile) : undefined;

      const payload = {
          name: form.name,
          code: form.code?.trim() || undefined,
          quantityTotal: form.quantity,
          lowStockThreshold: form.lowStockThreshold,
          sessionRate: form.sessionRate,
          rentEnabled: form.rentEnabled !== false,
          saleEnabled: Boolean(form.saleEnabled),
          salePackSize: form.salePackSize ?? 1,
          salePackPrice: form.salePackPrice ?? 0,
          currencyCode: form.currencyCode,
          notes: form.notes ?? '',
          status: form.status === 'Active' ? 'ACTIVE' : 'INACTIVE',
          condition: String(form.condition ?? 'GOOD').toUpperCase(),
          ...(imagePayload ? { image: imagePayload } : {})
      };

      if (editItem) {
        await adminApi.updateEquipment(editItem.equipmentId, payload);
        showToast({ type: 'success', title: t('toastUpdated') });
      } else {
        await adminApi.createEquipment({
          ...payload,
          notes: form.notes ?? null,
        });
        showToast({ type: 'success', title: t('toastAdded'), message: form.name });
      }
      await refreshEquipment();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to save equipment', message });
      setSaving(false);
      return;
    }
    setSaving(false);
    setImageFile(null);
    setModalOpen(false);
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    try {
      const result = await adminApi.deleteEquipment(deleteConfirm.equipmentId) as { code?: string } | null;
      await refreshEquipment();
      if (result?.code === 'EQUIPMENT_SOFT_DISABLED') {
        showToast({
          type: 'success',
          title: 'Equipment deactivated',
          message: 'Equipment is on active or upcoming bookings; the item is now inactive.'
        });
      } else {
        showToast({ type: 'success', title: 'Equipment deleted' });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to delete equipment', message });
      setDeleting(false);
      return;
    }
    setDeleting(false);
    setDeleteConfirm(null);
  };

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    const validationError = validateImageFile(file);
    if (validationError) {
      showToast({ type: 'error', title: 'Invalid image', message: validationError });
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) setForm(p => ({ ...p, image: dataUrl }));
    };
    reader.readAsDataURL(file);
  };

  const columns = [
    { key: 'name', header: 'Name', render: (v: unknown, row: Equipment) => (
      <div className="flex items-center gap-2">
        <span className="font-medium">{v as string}</span>
        {row.available <= row.lowStockThreshold && (
          <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">
            <AlertTriangle className="w-3 h-3" /> Low
          </span>
        )}
      </div>
    ), sortable: true },
    { key: 'quantity', header: 'Total Qty', render: (v: unknown) => <span className="font-medium">{v as number}</span> },
    { key: 'sessionRate', header: t('colRate'), render: (_v: unknown, row: Equipment) => (
      <div className="text-sm">
        {row.rentEnabled !== false && <div>{formatCurrency(row.sessionRate)} / session</div>}
        {row.saleEnabled && (
          <div className="text-xs text-slate-500">
            {t('packOf', { size: row.salePackSize ?? 1 })} · {formatCurrency(row.salePackPrice ?? 0)}
          </div>
        )}
      </div>
    ) },
    { key: 'status', header: 'Status', render: (v: unknown) => <EquipmentStatusBadge status={v as EquipmentStatus} /> },
    {
      key: 'actions', header: 'Action', render: (_v: unknown, row: Equipment) => (
        <div className="flex flex-wrap items-center gap-0.5" onClick={e => e.stopPropagation()}>
          <button
            type="button"
            className="p-1.5 rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-navy-700"
            onClick={() => setViewItem(row)}
            aria-label="View equipment details"
          >
            <Eye className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
          <button
            type="button"
            className="p-1.5 rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-navy-700"
            onClick={() => openEdit(row)}
            aria-label="Edit equipment"
          >
            <Edit className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
          <button className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => setDeleteConfirm(row)} aria-label="Delete equipment">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Add-ons & Equipment"
        subtitle={`${equipment.length} items tracked`}
        actions={
          <Button variant="gold" size="sm" icon={<Plus className="w-4 h-4" />} onClick={openAdd}>
            Add Equipment
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Equipment" value={stats.total} icon={<Package className="w-5 h-5 text-navy-700" />} iconBg="bg-navy-100" />
        <StatCard title="In use (on court)" value={stats.inUse} icon={<Activity className="w-5 h-5 text-blue-600" />} iconBg="bg-blue-100" />
        <StatCard title="Available (on shelf)" value={stats.available} icon={<CheckCircle className="w-5 h-5 text-emerald-600" />} iconBg="bg-emerald-100" />
        <StatCard title="Low Stock" value={stats.lowStock} icon={<AlertCircle className="w-5 h-5 text-amber-600" />} iconBg="bg-amber-100" />
      </div>

      {stats.lowStock > 0 && (
        <div className="flex items-center gap-2.5 p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-700">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span><strong>{stats.lowStock} item(s)</strong> are at or below the low stock threshold. Consider restocking.</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-100 shadow-card">
        <div className="p-4 border-b border-slate-100">
          <SearchAndFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search equipment..."
            filters={[
              { key: 'status', label: 'All Statuses', options: STATUSES.map(s => ({ value: s, label: s })), value: filterStatus, onChange: setFilterStatus },
            ]}
          />
        </div>
        {filtered.length === 0 ? (
          <EmptyState title="No equipment found" description="Add equipment to track usage and stock levels." action={{ label: 'Add Equipment', onClick: openAdd, icon: <Plus className="w-4 h-4" /> }} />
        ) : (
          <DataTable
            columns={columns as never}
            data={filtered as never}
            keyField="equipmentId"
            emptyMessage="No equipment found."
          />
        )}
      </div>

      {/* Add/Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editItem ? 'Edit equipment' : 'Add equipment'}
        subtitle={
          editItem
            ? 'Update stock levels and per-booking unit rate in Bahraini Dinar (BHD).'
            : 'Register an add-on and set its per-booking unit rate in BHD.'
        }
        accentBar="h-1 bg-gradient-to-r from-navy-800 via-navy-600 to-gold-500"
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="gold" loading={saving} onClick={handleSave}>
              {editItem ? 'Save changes' : 'Add equipment'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <Input label="Equipment name" required value={form.name || ''} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} error={formErrors.name} placeholder="e.g. Padel racket set" />
          <Input label="Catalog code (optional)" value={form.code || ''} onChange={e => setForm(p => ({ ...p, code: e.target.value }))} placeholder="e.g. racket" hint="Stable key for seeding and member booking catalog." />
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-slate-700">Upload Image (optional)</label>
            <input
              type="file"
              accept={ALLOWED_IMAGE_ACCEPT}
              onChange={e => handleImageUpload(e.target.files?.[0])}
              className="w-full border rounded-lg text-sm text-slate-700 file:mr-3 file:px-3 file:py-1.5 file:rounded-md file:border-0 file:bg-navy-100 file:text-navy-700 file:text-xs file:font-semibold border-slate-200 bg-white hover:border-slate-300 transition-all px-3 py-2"
            />
            <p className="text-xs text-slate-500">Upload JPEG, PNG, or WebP up to {formatMaxUploadSize()}.</p>
          </div>
          {form.image?.trim() && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">Preview</p>
              <img
                src={form.image}
                alt="Equipment preview"
                className="h-20 w-20 rounded-lg object-cover border border-slate-200 bg-white"
              />
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Total quantity" type="number" required value={form.quantity || ''} onChange={e => setForm(p => ({ ...p, quantity: parseInt(e.target.value) || 0 }))} error={formErrors.quantity} />
            {editItem && (
              <div className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2.5">
                <p className="text-xs font-medium text-slate-400">In use (on court now)</p>
                <p className="mt-0.5 text-sm font-semibold text-navy-900 tabular-nums">{editItem.inUse}</p>
                <p className="mt-1 text-xs text-slate-500">Computed from ongoing bookings; not editable.</p>
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={t("sessionRate") + " (BHD)"}
              type="number"
              step="0.01"
              min={0}
              value={form.sessionRate ?? ''}
              onChange={e => setForm(p => ({ ...p, sessionRate: parseFloat(e.target.value) || 0 }))}
              error={formErrors.sessionRate}
              rightIcon={<span className="text-[10px] font-extrabold uppercase tracking-wider text-navy-600 tabular-nums">BHD</span>}
            />
            <Input label="Currency" value={form.currencyCode || 'BHD'} onChange={e => setForm(p => ({ ...p, currencyCode: e.target.value.toUpperCase() }))} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.rentEnabled !== false}
                onChange={e => setForm(p => ({ ...p, rentEnabled: e.target.checked }))}
              />
              {t('availableForRent')}
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(form.saleEnabled)}
                onChange={e => setForm(p => ({ ...p, saleEnabled: e.target.checked }))}
              />
              {t('availableForSale')}
            </label>
          </div>
          {form.saleEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label={t('packSize')}
                type="number"
                min={1}
                value={form.salePackSize ?? 1}
                onChange={e => setForm(p => ({ ...p, salePackSize: parseInt(e.target.value) || 1 }))}
                error={formErrors.salePackSize}
              />
              <Input
                label={t('packPrice')}
                type="number"
                step="0.01"
                min={0}
                value={form.salePackPrice ?? 0}
                onChange={e => setForm(p => ({ ...p, salePackPrice: parseFloat(e.target.value) || 0 }))}
                error={formErrors.salePackPrice}
                rightIcon={<span className="text-[10px] font-extrabold uppercase tracking-wider text-navy-600 tabular-nums">BHD</span>}
              />
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Low stock alert threshold" type="number" value={form.lowStockThreshold || 2} onChange={e => setForm(p => ({ ...p, lowStockThreshold: parseInt(e.target.value) || 1 }))} hint="Alert when available quantity drops to this level." />
            <Select label="Status" value={form.status || ''} onChange={e => setForm(p => ({ ...p, status: e.target.value as EquipmentStatus }))} options={STATUSES.map(s => ({ value: s, label: s }))} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Condition"
              value={form.condition || 'Good'}
              onChange={e => setForm(p => ({ ...p, condition: e.target.value as EquipmentCondition }))}
              options={CONDITIONS.map(c => ({ value: c, label: c }))}
            />
            <div className="hidden sm:block" aria-hidden />
          </div>
          <Textarea
            label="Notes"
            value={form.notes || ''}
            onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
            placeholder="Internal notes, serial numbers, etc."
            rows={3}
          />
        </div>
      </Modal>

      {/* View details (read-only) */}
      <Modal
        isOpen={!!viewItem}
        onClose={() => setViewItem(null)}
        title={viewItem?.name ?? 'Equipment'}
        subtitle={viewItem ? `ID ${viewItem.equipmentId}` : undefined}
        accentBar="h-1 bg-gradient-to-r from-navy-800 via-navy-600 to-gold-500"
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setViewItem(null)}>Close</Button>
            <Button
              variant="gold"
              onClick={() => {
                if (!viewItem) return;
                const row = viewItem;
                setViewItem(null);
                openEdit(row);
              }}
              icon={<Edit className="h-4 w-4" strokeWidth={2} />}
            >
              Edit
            </Button>
          </>
        }
      >
        {viewItem && (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {viewItem.image && (
              <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5 sm:col-span-2">
                <dt className="text-xs font-medium text-slate-400">Image</dt>
                <dd className="mt-2">
                  <img
                    src={viewItem.image}
                    alt={viewItem.name}
                    className="h-24 w-24 rounded-lg object-cover border border-slate-200 bg-white"
                  />
                </dd>
              </div>
            )}
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-xs font-medium text-slate-400">Total quantity</dt>
              <dd className="mt-0.5 text-sm font-semibold text-navy-900 tabular-nums">{viewItem.quantity}</dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-xs font-medium text-slate-400">In use (on court now)</dt>
              <dd className="mt-0.5 text-sm font-semibold text-navy-900 tabular-nums">{viewItem.inUse}</dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-xs font-medium text-slate-400">Available (on shelf)</dt>
              <dd className="mt-0.5 text-sm font-semibold text-navy-900 tabular-nums">{viewItem.available}</dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-xs font-medium text-slate-400">{t('sessionRate')}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-navy-900 tabular-nums">{formatCurrency(viewItem.sessionRate)} / session</dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-xs font-medium text-slate-400">{t('sale')}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-navy-900">
                {viewItem.saleEnabled
                  ? `${t('packOf', { size: viewItem.salePackSize ?? 1 })} · ${formatCurrency(viewItem.salePackPrice ?? 0)}`
                  : t('saleDisabled')}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-xs font-medium text-slate-400">Condition</dt>
              <dd className={`mt-0.5 text-sm ${conditionLabelClass[viewItem.condition]}`}>{viewItem.condition}</dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-xs font-medium text-slate-400">Status</dt>
              <dd className="mt-0.5"><EquipmentStatusBadge status={viewItem.status} /></dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5 sm:col-span-2">
              <dt className="text-xs font-medium text-slate-400">Low stock threshold</dt>
              <dd className="mt-0.5 text-sm font-semibold text-navy-900 tabular-nums">{viewItem.lowStockThreshold}</dd>
            </div>
            {viewItem.notes?.trim() && (
              <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5 sm:col-span-2">
                <dt className="text-xs font-medium text-slate-400">Notes</dt>
                <dd className="mt-0.5 text-sm text-slate-700 leading-relaxed">{viewItem.notes}</dd>
              </div>
            )}
          </dl>
        )}
      </Modal>

      {/* Delete Confirm */}      <ConfirmDialog
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
        title="Delete Equipment"
        message={`Delete "${deleteConfirm?.name}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
      />
    </div>
  );
};
