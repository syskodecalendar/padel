import type { PartnerEnquiry, PartnerEnquiryUpdate, EnquiryStatus } from '../types';

export function mapEnquiryStatus(status: unknown): EnquiryStatus {
  if (status === 'REVIEWED') return 'Reviewed';
  if (status === 'CONTACTED') return 'Contacted';
  if (status === 'REJECTED') return 'Rejected';
  return 'New';
}

export function mapEnquiryUpdates(updates: unknown): PartnerEnquiryUpdate[] | undefined {
  if (!Array.isArray(updates)) return undefined;
  return updates.map((row: Record<string, unknown>): PartnerEnquiryUpdate => ({
    id: String(row.id ?? ''),
    fromStatus: String(row.fromStatus ?? ''),
    toStatus: String(row.toStatus ?? ''),
    notes: row.notes ? String(row.notes) : undefined,
    createdAt: String(row.createdAt ?? new Date().toISOString()),
  }));
}

export function mapPartnerEnquiryRow(row: Record<string, unknown>): PartnerEnquiry {
  return {
    enquiryId: String(row.id ?? ''),
    name: String(row.name ?? ''),
    company: String(row.company ?? ''),
    email: String(row.email ?? ''),
    phone: String(row.phone ?? ''),
    sponsorshipGoal: String(row.sponsorshipGoal ?? ''),
    status: mapEnquiryStatus(row.status),
    adminNotes: row.adminNotes ? String(row.adminNotes) : undefined,
    submittedAt: String(row.submittedAt ?? row.createdAt ?? new Date().toISOString()).slice(0, 10),
    updates: mapEnquiryUpdates(row.updates),
  };
}
