import React, { useState, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Handshake, Eye, Mail, Phone, Building2,
  Target, Calendar, MessageSquare, ChevronDown,
} from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { StatCard } from '../../components/ui/Card';
import { SearchAndFilterBar } from '../../components/ui/SearchAndFilterBar';
import { Drawer } from '../../components/ui/Drawer';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatDate } from '../../utils/formatters';
import type { PartnerEnquiry, EnquiryStatus } from '../../types';
import { adminApi } from '../../api/client';
import { mapEnquiryStatus, mapPartnerEnquiryRow } from '../../utils/mapPartnerEnquiry';

const STATUSES: EnquiryStatus[] = ['New', 'Reviewed', 'Contacted', 'Rejected'];

const STATUS_STYLES: Record<EnquiryStatus, string> = {
  New: 'bg-blue-50 text-blue-700 border border-blue-200',
  Reviewed: 'bg-amber-50 text-amber-700 border border-amber-200',
  Contacted: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  Rejected: 'bg-red-50 text-red-500 border border-red-200',
};

const STATUS_DOT: Record<EnquiryStatus, string> = {
  New: 'bg-blue-500',
  Reviewed: 'bg-amber-400',
  Contacted: 'bg-emerald-500',
  Rejected: 'bg-red-400',
};

const StatusSelect: React.FC<{
  value: EnquiryStatus;
  onChange: (s: EnquiryStatus) => void;
}> = ({ value, onChange }) => (
  <div className="relative inline-block">
    <select
      value={value}
      onChange={e => onChange(e.target.value as EnquiryStatus)}
      className="appearance-none pl-3 pr-8 py-1.5 text-xs font-semibold rounded-lg border bg-white focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500 cursor-pointer transition-colors"
      style={{ borderColor: 'rgb(226 232 240)' }}
    >
      {STATUSES.map(s => (
        <option key={s} value={s}>{s}</option>
      ))}
    </select>
    <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
  </div>
);

export const PartnerEnquiryPage: React.FC = () => {
  const { t } = useTranslation(['partner', 'common', 'nav']);

  const { partnerEnquiries, setPartnerEnquiries, refreshPartnerEnquiries } = useAppData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [drawerEnquiry, setDrawerEnquiry] = useState<PartnerEnquiry | null>(null);
  const [drawerNotes, setDrawerNotes] = useState('');
  const [drawerStatus, setDrawerStatus] = useState<EnquiryStatus>('New');
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadEnquiries = useCallback(async () => {
    setListLoading(true);
    setLoadError(null);
    try {
      await refreshPartnerEnquiries();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to load partner enquiries.';
      setLoadError(message);
    } finally {
      setListLoading(false);
    }
  }, [refreshPartnerEnquiries]);

  const stats = useMemo(() => ({
    total: partnerEnquiries.length,
    newCount: partnerEnquiries.filter(e => e.status === 'New').length,
    contacted: partnerEnquiries.filter(e => e.status === 'Contacted').length,
    rejected: partnerEnquiries.filter(e => e.status === 'Rejected').length,
  }), [partnerEnquiries]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return partnerEnquiries.filter(e => {
      if (q && !e.name.toLowerCase().includes(q) && !e.company.toLowerCase().includes(q) && !e.email.toLowerCase().includes(q)) return false;
      if (filterStatus && e.status !== filterStatus) return false;
      return true;
    });
  }, [partnerEnquiries, search, filterStatus]);

  const openDrawer = async (e: PartnerEnquiry) => {
    setDrawerEnquiry(e);
    setDrawerStatus(e.status);
    setDrawerNotes(e.adminNotes ?? '');
    setDrawerLoading(true);
    try {
      const detail = await adminApi.getPartnerEnquiry(e.enquiryId);
      const mapped = mapPartnerEnquiryRow(detail as Record<string, unknown>);
      setDrawerEnquiry(mapped);
      setDrawerStatus(mapped.status);
      setDrawerNotes(mapped.adminNotes ?? '');
    } catch {
      /* keep list row if detail fetch fails */
    } finally {
      setDrawerLoading(false);
    }
  };

  const saveDrawer = async () => {
    if (!drawerEnquiry) return;
    try {
      const updated = await adminApi.patchPartnerEnquiry(drawerEnquiry.enquiryId, {
        status: drawerStatus.toUpperCase(),
        adminNotes: drawerNotes.trim() || null
      });
      const mapped = mapPartnerEnquiryRow(updated as Record<string, unknown>);
      setPartnerEnquiries(prev =>
        prev.map(e => (e.enquiryId === mapped.enquiryId ? mapped : e))
      );
      showToast({ type: 'success', title: 'Enquiry updated', message: `${drawerEnquiry.name}'s enquiry has been saved.` });
      setDrawerEnquiry(null);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to update enquiry', message });
    }
  };

  const updateStatusInline = async (enquiryId: string, status: EnquiryStatus) => {
    const previous = partnerEnquiries.find(e => e.enquiryId === enquiryId);
    setPartnerEnquiries(prev => prev.map(e => (e.enquiryId === enquiryId ? { ...e, status } : e)));
    try {
      const updated = await adminApi.patchPartnerEnquiry(enquiryId, { status: status.toUpperCase() });
      const mapped = mapPartnerEnquiryRow(updated as Record<string, unknown>);
      setPartnerEnquiries(prev => prev.map(e => (e.enquiryId === enquiryId ? mapped : e)));
    } catch (error: unknown) {
      if (previous) {
        setPartnerEnquiries(prev => prev.map(e => (e.enquiryId === enquiryId ? previous : e)));
      }
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to update status', message });
    }
  };

  return (
    <div className="space-y-5">

      {/* ── Header ── */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900">Partner Enquiries</h1>
          <p className="text-sm text-slate-500 mt-1">
            Sponsorship and partnership requests submitted from the public site.
          </p>
        </div>
      </div>

      {/* ── Stat tiles ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Enquiries"
          value={stats.total}
          icon={<Handshake className="w-5 h-5 text-navy-600" />}
          iconBg="bg-navy-50"
          accentBar="h-1 bg-gradient-to-r from-navy-500 to-navy-400"
        />
        <StatCard
          title="New"
          value={stats.newCount}
          icon={<Mail className="w-5 h-5 text-blue-600" />}
          iconBg="bg-blue-50"
          sparkColor="#3b82f6"
          accentBar="h-1 bg-gradient-to-r from-blue-500 to-blue-400"
        />
        <StatCard
          title="Contacted"
          value={stats.contacted}
          icon={<Phone className="w-5 h-5 text-emerald-600" />}
          iconBg="bg-emerald-50"
          sparkColor="#10b981"
          accentBar="h-1 bg-gradient-to-r from-emerald-500 to-teal-400"
        />
        <StatCard
          title="Rejected"
          value={stats.rejected}
          icon={<Target className="w-5 h-5 text-red-500" />}
          iconBg="bg-red-50"
          sparkColor="#ef4444"
          accentBar="h-1 bg-gradient-to-r from-red-400 to-rose-400"
        />
      </div>

      {/* ── Search + Filter ── */}
      <SearchAndFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, company or email…"
        filters={[
          {
            key: 'status',
            label: 'All Statuses',
            options: STATUSES.map(s => ({ value: s, label: s })),
            value: filterStatus,
            onChange: setFilterStatus,
          },
        ]}
      />

      {/* ── Table ── */}
      {listLoading ? (
        <p className="text-sm text-slate-500 py-8 text-center">Loading partner enquiries…</p>
      ) : loadError ? (
        <EmptyState
          title="Could not load enquiries"
          description={loadError}
          action={{ label: 'Retry', onClick: () => void loadEnquiries() }}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={partnerEnquiries.length === 0 ? 'No enquiries yet' : 'No enquiries found'}
          description={
            partnerEnquiries.length === 0
              ? 'Submissions from the sponsorship form will appear here.'
              : 'No partner enquiries match your current search or filters.'
          }
        />
      ) : (
        <div className="bg-white border border-slate-100 rounded-xl shadow-card overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  {['Enquirer', 'Company', 'Contact', 'Goal', 'Submitted', 'Status', ''].map(h => (
                    <th
                      key={h}
                      className="py-3 px-4 text-[10px] font-extrabold uppercase tracking-widest text-slate-400"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map(enq => (
                  <tr key={enq.enquiryId} className="group hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="text-sm font-semibold text-navy-900 leading-snug">{enq.name}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{enq.enquiryId}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="text-sm text-navy-800 font-medium">{enq.company}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-xs text-slate-700">{enq.email}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{enq.phone}</p>
                    </td>
                    <td className="py-3.5 px-4 max-w-[240px]">
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {enq.sponsorshipGoal}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {formatDate(enq.submittedAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusSelect
                        value={enq.status}
                        onChange={s => updateStatusInline(enq.enquiryId, s)}
                      />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => openDrawer(enq)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-navy-900 text-white hover:bg-navy-700 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3 p-4">
            {filtered.map(enq => (
              <div
                key={enq.enquiryId}
                className="rounded-xl border border-slate-100 bg-white p-4 shadow-sm"
              >
                <div className="mb-3">
                  <p className="text-sm font-semibold text-navy-900">{enq.name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-400 break-all">{enq.enquiryId}</p>
                </div>

                <dl className="space-y-2.5">
                  <div className="grid grid-cols-[minmax(0,34%)_1fr] gap-x-3 gap-y-1 items-start">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Company</dt>
                    <dd className="min-w-0 text-sm text-navy-800 break-words">{enq.company || '—'}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,34%)_1fr] gap-x-3 gap-y-1 items-start">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Email</dt>
                    <dd className="min-w-0 text-sm text-slate-700 break-all">{enq.email}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,34%)_1fr] gap-x-3 gap-y-1 items-start">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Phone</dt>
                    <dd className="min-w-0 text-sm text-slate-700 break-words">{enq.phone || '—'}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,34%)_1fr] gap-x-3 gap-y-1 items-start">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Goal</dt>
                    <dd className="min-w-0 text-sm text-slate-600 leading-relaxed break-words">{enq.sponsorshipGoal}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,34%)_1fr] gap-x-3 gap-y-1 items-start">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Submitted</dt>
                    <dd className="min-w-0 text-sm text-slate-500">{formatDate(enq.submittedAt)}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,34%)_1fr] gap-x-3 gap-y-1 items-start">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Status</dt>
                    <dd className="min-w-0">
                      <StatusSelect
                        value={enq.status}
                        onChange={s => updateStatusInline(enq.enquiryId, s)}
                      />
                    </dd>
                  </div>
                </dl>

                <div className="mt-3 border-t border-slate-100 pt-3">
                  <button
                    onClick={() => openDrawer(enq)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-navy-700"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View enquiry
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="px-4 py-2.5 border-t border-slate-100 text-xs text-slate-400 text-right">
            {filtered.length} {filtered.length === 1 ? 'enquiry' : 'enquiries'}
            {filterStatus || search ? ` · filtered from ${partnerEnquiries.length} total` : ''}
          </div>
        </div>
      )}

      {/* ── Detail Drawer ── */}
      <Drawer
        isOpen={!!drawerEnquiry}
        onClose={() => setDrawerEnquiry(null)}
        title={drawerEnquiry?.name ?? ''}
        subtitle={drawerEnquiry?.company}
        width="max-w-xl"
        footer={
          <>
            <button
              onClick={() => setDrawerEnquiry(null)}
              className="px-5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={saveDrawer}
              className="px-6 py-2.5 text-sm font-semibold bg-gold-500 hover:bg-gold-400 text-navy-950 rounded-lg transition-colors shadow-sm"
            >
              Save Changes
            </button>
          </>
        }
      >
        {drawerEnquiry && (
          <div className="space-y-6">
            {drawerLoading ? (
              <p className="text-sm text-slate-500">Loading enquiry details…</p>
            ) : null}

            {/* Contact details */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Email</p>
                <a href={`mailto:${drawerEnquiry.email}`} className="text-sm font-medium text-navy-800 hover:text-gold-600 transition-colors break-all">
                  {drawerEnquiry.email}
                </a>
              </div>
              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Phone</p>
                <p className="text-sm font-medium text-navy-800">{drawerEnquiry.phone}</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Company</p>
                <p className="text-sm font-medium text-navy-800">{drawerEnquiry.company}</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Submitted</p>
                <p className="text-sm font-medium text-navy-800">{formatDate(drawerEnquiry.submittedAt)}</p>
              </div>
            </div>

            {/* Sponsorship goal */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Target className="w-4 h-4 text-slate-400" />
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Sponsorship Goal</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-sm text-slate-700 leading-relaxed">{drawerEnquiry.sponsorshipGoal}</p>
              </div>
            </div>

            {/* Status */}
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-2">Status</p>
              <div className="flex flex-wrap gap-2">
                {STATUSES.map(s => (
                  <button
                    key={s}
                    onClick={() => setDrawerStatus(s)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      drawerStatus === s
                        ? STATUS_STYLES[s] + ' shadow-sm'
                        : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[s]}`} />
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {drawerEnquiry.updates && drawerEnquiry.updates.length > 0 && (
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-2">Status history</p>
                <div className="space-y-2">
                  {drawerEnquiry.updates.map(update => (
                    <div key={update.id} className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                      <p className="text-xs font-semibold text-navy-800">
                        {mapEnquiryStatus(update.fromStatus)} → {mapEnquiryStatus(update.toStatus)}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">{formatDate(update.createdAt.slice(0, 10))}</p>
                      {update.notes && (
                        <p className="text-sm text-slate-600 mt-2 leading-relaxed">{update.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Admin notes */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <MessageSquare className="w-4 h-4 text-slate-400" />
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Admin Notes</p>
              </div>
              <textarea
                value={drawerNotes}
                onChange={e => setDrawerNotes(e.target.value)}
                rows={4}
                placeholder="Add internal notes about this enquiry (not visible to the partner)…"
                className="w-full px-3 py-2.5 text-sm text-navy-900 bg-white border border-slate-200 rounded-xl placeholder-slate-300 focus:outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 resize-none transition-all leading-relaxed"
              />
            </div>

          </div>
        )}
      </Drawer>

    </div>
  );
};
