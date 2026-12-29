import React from 'react';
import type { BookingStatus, PaymentStatus, CourtStatus, MemberStatus, CoachStatus, EquipmentStatus } from '../../types';
import { bookingStatusColor, paymentStatusColor, courtStatusColor, memberStatusColor, coachStatusColor, equipmentStatusColor } from '../../utils/statusColors';

interface BadgeProps {
  label: string;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ label, className = '' }) => (
  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${className}`}>
    {label}
  </span>
);

export const BookingStatusBadge: React.FC<{ status: BookingStatus }> = ({ status }) => (
  <Badge label={status} className={bookingStatusColor[status]} />
);

export const PaymentStatusBadge: React.FC<{ status: PaymentStatus }> = ({ status }) => (
  <Badge label={status} className={paymentStatusColor[status]} />
);

export const CourtStatusBadge: React.FC<{ status: CourtStatus }> = ({ status }) => (
  <Badge label={status} className={courtStatusColor[status]} />
);

export const MemberStatusBadge: React.FC<{ status: MemberStatus }> = ({ status }) => (
  <Badge label={status} className={memberStatusColor[status]} />
);

export const CoachStatusBadge: React.FC<{ status: CoachStatus }> = ({ status }) => (
  <Badge label={status} className={coachStatusColor[status]} />
);

export const EquipmentStatusBadge: React.FC<{ status: EquipmentStatus }> = ({ status }) => (
  <Badge label={status} className={equipmentStatusColor[status]} />
);

interface MembershipBadgeProps { type: string }
export const MembershipBadge: React.FC<MembershipBadgeProps> = ({ type }) => {
  const map: Record<string, string> = {
    VIP: 'bg-gold-100 text-gold-700',
    Premium: 'bg-blue-100 text-blue-700',
    Standard: 'bg-slate-100 text-slate-600',
    Guest: 'bg-slate-50 text-slate-500',
  };
  return <Badge label={type} className={map[type] || 'bg-slate-100 text-slate-600'} />;
};
