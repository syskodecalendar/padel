import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Plus, Pencil as Edit, Trash2, ChevronUp, ChevronDown, Globe, ImageIcon,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Modal, ConfirmDialog } from '../../components/ui/Modal';
import { Input, Textarea } from '../../components/ui/Input';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { adminApi, getFileContentUrl } from '../../api/client';
import type { AboutFacilityItem } from '../../types';
import {
  ALLOWED_IMAGE_ACCEPT,
  prepareImageUpload,
  validateImageFile,
} from '../../utils/fileUpload';

function mapRow(row: unknown): AboutFacilityItem {
  const r = row as Record<string, unknown>;
  return {
    id: String(r.id ?? ''),
    title: String(r.title ?? ''),
    description: String(r.description ?? ''),
    imageFileId: r.imageFileId != null ? String(r.imageFileId) : null,
    sortOrder: Number(r.sortOrder ?? 0),
    isPublished: Boolean(r.isPublished ?? true),
  };
}

const emptyForm = () => ({
  title: '',
  description: '',
  isPublished: true,
});

export const AboutFacilitiesPage: React.FC = () => {
  const { t } = useTranslation(['website', 'common', 'nav']);

  const { showToast } = useToast();
  const [items, setItems] = useState<AboutFacilityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState<AboutFacilityItem | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<AboutFacilityItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminApi.getAboutFacilitiesAdmin();
      setItems(Array.isArray(rows) ? rows.map(mapRow) : []);
    } catch (error: unknown) {
      showToast({
        type: 'error',
        title: 'Failed to load facilities',
        message: error instanceof Error ? error.message : 'Request failed',
      });
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openAdd = () => {
    setEditItem(null);
    setForm(emptyForm());
    setImageFile(null);
    setImagePreview(null);
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (item: AboutFacilityItem) => {
    setEditItem(item);
    setForm({
      title: item.title,
      description: item.description,
      isPublished: item.isPublished,
    });
    setImageFile(null);
    setImagePreview(item.imageFileId ? getFileContentUrl(item.imageFileId) : null);
    setFormErrors({});
    setModalOpen(true);
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.title.trim()) errs.title = 'Title is required.';
    if (form.title.trim().length > 120) errs.title = 'Title must be 120 characters or fewer.';
    if (!form.description.trim()) errs.description = 'Description is required.';
    if (form.description.trim().length < 10) errs.description = 'Description must be at least 10 characters.';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const imagePayload = imageFile ? await prepareImageUpload(imageFile) : undefined;

      if (editItem) {
        await adminApi.updateAboutFacility(editItem.id, {
          title: form.title.trim(),
          description: form.description.trim(),
          isPublished: form.isPublished,
          ...(imagePayload ? { image: imagePayload } : {})
        });
      } else {
        await adminApi.createAboutFacility({
          title: form.title.trim(),
          description: form.description.trim(),
          isPublished: form.isPublished,
          ...(imagePayload ? { image: imagePayload } : {})
        });
      }

      showToast({
        type: 'success',
        title: editItem ? 'Facility updated' : 'Facility added',
        message: form.title.trim(),
      });
      setModalOpen(false);
      await refresh();
    } catch (error: unknown) {
      showToast({
        type: 'error',
        title: 'Save failed',
        message: error instanceof Error ? error.message : 'Request failed',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    try {
      await adminApi.deleteAboutFacility(deleteConfirm.id);
      showToast({ type: 'success', title: 'Facility removed', message: deleteConfirm.title });
      setDeleteConfirm(null);
      await refresh();
    } catch (error: unknown) {
      showToast({
        type: 'error',
        title: 'Delete failed',
        message: error instanceof Error ? error.message : 'Request failed',
      });
    } finally {
      setDeleting(false);
    }
  };

  const moveItem = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    try {
      await adminApi.reorderAboutFacilities(next.map((row) => row.id));
      setItems(next);
    } catch (error: unknown) {
      showToast({
        type: 'error',
        title: 'Reorder failed',
        message: error instanceof Error ? error.message : 'Request failed',
      });
    }
  };

  const onImagePick = (file: File | null) => {
    if (!file) {
      setImageFile(null);
      setImagePreview(editItem?.imageFileId ? getFileContentUrl(editItem.imageFileId) : null);
      return;
    }
    const validationError = validateImageFile(file);
    if (validationError) {
      showToast({
        type: 'error',
        title: 'Image not allowed',
        message: validationError,
      });
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Website Content"
        subtitle="Manage facility cards shown on the public About page."
        actions={
          <Button icon={<Plus className="w-4 h-4" />} onClick={openAdd}>
            Add facility
          </Button>
        }
      />

      <div className="bg-white rounded-xl border border-slate-100 shadow-card overflow-hidden">
        {!loading && items.length > 0 && (
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="text-sm leading-relaxed text-slate-500">
              {items.length} {items.length === 1 ? 'facility' : 'facilities'} · order matches the public About page
            </p>
            <Button
              variant="outline"
              size="sm"
              icon={<Plus className="w-4 h-4" />}
              onClick={openAdd}
              className="w-full justify-center sm:w-auto"
            >
              Add facility
            </Button>
          </div>
        )}
        {loading ? (
          <p className="p-8 text-sm text-slate-500">Loading facilities…</p>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Globe className="w-10 h-10 text-slate-300" />}
            title="No facility cards yet"
            description="Add locker, café, and other amenities for visitors to see on the About page."
            actionLabel="Add facility"
            onAction={openAdd}
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((item, index) => {
              const thumbnail = (
                <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 sm:h-20 sm:w-28">
                  {item.imageFileId ? (
                    <img
                      src={getFileContentUrl(item.imageFileId)}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-300">
                      <ImageIcon className="h-8 w-8" />
                    </div>
                  )}
                </div>
              );

              const titleRow = (
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-navy-900 break-words">{item.title}</h3>
                  <Badge
                    label={item.isPublished ? 'Published' : 'Draft'}
                    className={item.isPublished ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}
                  />
                </div>
              );

              const titleBlock = (
                <div className="min-w-0 flex-1">
                  {titleRow}
                  <p className="mt-1 hidden text-sm leading-relaxed text-slate-600 line-clamp-2 sm:block">
                    {item.description}
                  </p>
                </div>
              );

              const reorderButtons = (
                <div className="flex shrink-0 gap-1 sm:flex-col">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => void moveItem(index, -1)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                    aria-label="Move up"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === items.length - 1}
                    onClick={() => void moveItem(index, 1)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                    aria-label="Move down"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              );

              const actionButtons = (
                <div className="flex w-full gap-2 sm:w-auto sm:shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Edit className="w-4 h-4" />}
                    onClick={() => openEdit(item)}
                    className="flex-1 justify-center sm:flex-none"
                  >
                    Edit
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    icon={<Trash2 className="w-4 h-4" />}
                    onClick={() => setDeleteConfirm(item)}
                    className="flex-1 justify-center sm:flex-none"
                  >
                    Delete
                  </Button>
                </div>
              );

              return (
                <li key={item.id} className="p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:hidden">
                    <div className="flex items-start gap-3">
                      {thumbnail}
                      <div className="min-w-0 flex-1">{titleRow}</div>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-600 break-words">{item.description}</p>
                    <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      {reorderButtons}
                      {actionButtons}
                    </div>
                  </div>

                  <div className="hidden items-start gap-4 sm:flex">
                    {thumbnail}
                    {titleBlock}
                    {reorderButtons}
                    {actionButtons}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editItem ? 'Edit facility' : 'Add new facility'}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void handleSave()} loading={saving}>
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Title"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            error={formErrors.title}
          />
          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            rows={5}
            error={formErrors.description}
          />
          <div>
            <p className="text-xs font-semibold text-slate-500 mb-2">Photo</p>
            {imagePreview && (
              <img src={imagePreview} alt="" className="mb-2 h-32 w-full rounded-lg object-cover border border-slate-200" />
            )}
            <input
              type="file"
              accept={ALLOWED_IMAGE_ACCEPT}
              onChange={(e) => onImagePick(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-navy-800"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) => setForm((p) => ({ ...p, isPublished: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-navy-900"
            />
            Published on About page
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={() => void handleDelete()}
        title="Delete facility card?"
        message={`Remove "${deleteConfirm?.title}" from the About page?`}
        confirmLabel="Delete"
        danger
        loading={deleting}
      />
    </div>
  );
};
