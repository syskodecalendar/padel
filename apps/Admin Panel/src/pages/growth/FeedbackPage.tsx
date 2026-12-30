import { useState } from 'react';
import { MessageSquare, RefreshCw, Star } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { growthRequest } from '../../api/client';
import type { Data, Feedback, FeedbackSummary, Page } from './types';
import { dateTime, Dialog, Empty, FormDialog, label, Metric, panel, ResourceState, Status, useOperation, useResource } from './shared';

const typeLabel: Record<string, string> = { BOOKING: 'Bookings & courts', TOURNAMENT: 'Tournaments', GENERAL: 'General' };
const statuses = ['NEW', 'REVIEWED', 'RESOLVED'];
const filterClass = 'mt-1 block rounded-xl border border-slate-200 bg-white p-2.5 text-sm text-navy-900';

function Stars({ value }: { value: number | null }) {
  if (value === null) return <span className="text-xs text-slate-500">No rating</span>;
  return <span className="inline-flex gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map(n => <Star key={n} className={`h-4 w-4 ${n <= value ? 'fill-gold-500 text-gold-500' : 'text-slate-300'}`} />)}
  </span>;
}

function about(row: Feedback) {
  if (row.booking) return `${row.booking.court.name} · ${dateTime(row.booking.startTime)}`;
  if (row.event) return `${row.event.title} · ${dateTime(row.event.startsAt)}`;
  return 'General feedback';
}

export function FeedbackPage() {
  const [type, setType] = useState(''), [status, setStatus] = useState(''), [cursors, setCursors] = useState<string[]>([]);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const query = new URLSearchParams({ limit: '30' });
  if (type) query.set('type', type);
  if (status) query.set('status', status);
  if (cursors.length) query.set('cursor', cursors[cursors.length - 1]);
  const list = useResource<Page<Feedback>>(`/feedback?${query}`);
  const summary = useResource<Data<FeedbackSummary>>('/feedback/summary');
  const { busy, run } = useOperation();
  const refresh = () => { list.reload(); summary.reload(); };
  const next = list.data?.meta.nextCursor;

  const review = (row: Feedback) => setDialog({
    title: 'Review feedback', subtitle: `${row.user.fullName} · ${about(row)}`,
    fields: [
      { key: 'status', label: 'Status', type: 'select', required: true, options: statuses.map(value => ({ value, label: label(value) })) },
      { key: 'adminNote', label: 'Internal note', type: 'textarea', hint: 'Only staff can see this note. The customer is not notified.' }
    ],
    initial: { status: row.status === 'NEW' ? 'REVIEWED' : row.status, adminNote: row.adminNote },
    save: v => run(() => growthRequest(`/feedback/${row.id}`, 'PATCH', { status: v.status, adminNote: v.adminNote, version: row.version }), 'Feedback updated', refresh)
  });

  return <>
    <PageHeader title="Feedback" subtitle="Customer ratings and comments on bookings, tournaments and the club." elevated icon={<MessageSquare />}
      actions={<Button variant="outline" icon={<RefreshCw size={16} />} onClick={refresh}>Refresh</Button>} />
    <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Metric title="Waiting for review" value={summary.data?.data.open ?? '—'} caption={`${summary.data?.data.total ?? 0} received in total`} />
      {(summary.data?.data.byType ?? []).map(t => <Metric key={t.type} title={typeLabel[t.type]} value={t.averageRating === null ? '—' : `${t.averageRating.toFixed(1)} / 5`} caption={`${t.count} received`} />)}
    </div>
    <div className="mb-5 flex flex-wrap gap-3">
      <label className="text-xs font-semibold text-slate-500">About<select className={filterClass} value={type} onChange={e => { setType(e.target.value); setCursors([]); }}><option value="">All feedback</option>{Object.entries(typeLabel).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-500">Status<select className={filterClass} value={status} onChange={e => { setStatus(e.target.value); setCursors([]); }}><option value="">Any status</option>{statuses.map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label>
    </div>
    <ResourceState loading={list.loading} error={list.error} retry={refresh}>
      {!list.data?.data.length ? <Empty title="No feedback here yet">Feedback sent from the customer app appears on this page.</Empty> :
        <div className="grid gap-4">{list.data.data.map(row => <article key={row.id} className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="font-semibold text-navy-900">{row.user.fullName}</h2><p className="mt-1 text-xs text-slate-500">{row.user.email} · {dateTime(row.createdAt)}</p></div>
            <div className="flex items-center gap-3"><Stars value={row.rating} /><Status value={row.status} /></div>
          </div>
          <p className="mt-3 text-xs font-semibold text-slate-500">{typeLabel[row.type]}{row.type !== 'GENERAL' && ` · ${about(row)}`}</p>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">{row.message || 'No comment left.'}</p>
          {row.adminNote && <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-sm text-slate-600"><b>Staff note:</b> {row.adminNote}</p>}
          <div className="mt-4"><Button size="sm" variant="outline" disabled={busy} onClick={() => review(row)}>Review</Button></div>
        </article>)}</div>}
      {(cursors.length > 0 || next) && <div className="mt-5 flex gap-3">
        <Button variant="outline" disabled={!cursors.length} onClick={() => setCursors(c => c.slice(0, -1))}>Newer</Button>
        <Button variant="outline" disabled={!next} onClick={() => next && setCursors(c => [...c, next])}>Older</Button>
      </div>}
    </ResourceState>
    {dialog && <FormDialog dialog={dialog} busy={busy} onClose={() => setDialog(null)} />}
  </>;
}
