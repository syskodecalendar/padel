import type { BookingStatus, PaymentStatus, CourtStatus, MemberStatus, CoachStatus, EquipmentStatus, NotificationCategory } from '../types';

export const bookingStatusColor: Record<BookingStatus, string> = {
  Confirmed: 'bg-emerald-100 text-emerald-700',
  Cancelled: 'bg-red-100 text-red-700',
  Completed: 'bg-slate-100 text-slate-600',
};

export const paymentStatusColor: Record<PaymentStatus, string> = {
  Pending: 'bg-amber-100 text-amber-800',
  Confirmed: 'bg-emerald-100 text-emerald-700',
  Cancelled: 'bg-blue-100 text-blue-700',
  Failed: 'bg-red-100 text-red-700',
  Refunded: 'bg-violet-100 text-violet-700',
};

export const courtStatusColor: Record<CourtStatus, string> = {
  Active: 'bg-emerald-100 text-emerald-700',
  Inactive: 'bg-slate-100 text-slate-500',
  Maintenance: 'bg-amber-100 text-amber-700',
};

export const memberStatusColor: Record<MemberStatus, string> = {
  Active: 'bg-emerald-100 text-emerald-700',
  Inactive: 'bg-slate-100 text-slate-500',
  Suspended: 'bg-red-100 text-red-700',
};

export const coachStatusColor: Record<CoachStatus, string> = {
  Active: 'bg-emerald-100 text-emerald-700',
  Inactive: 'bg-slate-100 text-slate-500',
  'On Leave': 'bg-amber-100 text-amber-700',
};

export const equipmentStatusColor: Record<EquipmentStatus, string> = {
  Active: 'bg-emerald-100 text-emerald-700',
  Inactive: 'bg-slate-100 text-slate-600',
};

export const notificationCategoryColor: Record<NotificationCategory, string> = {
  Booking: 'bg-blue-100 text-blue-700',
  Payment: 'bg-emerald-100 text-emerald-700',
  System: 'bg-slate-100 text-slate-600',
  Member: 'bg-violet-100 text-violet-700',
};

export const bookingStatusDot: Record<BookingStatus, string> = {
  Confirmed: 'bg-emerald-500',
  Cancelled: 'bg-red-500',
  Completed: 'bg-slate-400',
};
