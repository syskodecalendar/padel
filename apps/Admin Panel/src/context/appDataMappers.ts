import type {
  Booking,
  BookingAddonLine,
  Court,
  CourtSlot,
  Payment,
  Member,
  Coach,
  Equipment,
  Notification,
  ClubSettings,
  Offer
} from '../types';
import { getFileContentUrl } from '../api/client';
import { mapPartnerEnquiryRow } from '../utils/mapPartnerEnquiry';
import type { PartnerEnquiry } from '../types';

export type ApiRow = Record<string, unknown>;

export const EMPTY_SETTINGS: ClubSettings = {
  clubName: '',
  address: '',
  phone: '',
  email: '',
  website: '',
  websiteLanguage: 'en',
  currency: 'BHD',
  timezone: 'Asia/Bahrain',
  bookingLeadTime: 0,
  cancellationHours: 0,
  maxBookingsPerMember: 0,
  autoConfirm: false,
  emailNotifications: false,
  smsNotifications: false,
  overdueReminders: false,
  bookingsOpen: false,
  paymentCashOnArrivalEnabled: true,
  paymentBenefitGatewayEnabled: true,
  paymentBenefitPayEnabled: true,
  paymentEazyGatewayEnabled: true,
  paymentApplePayEnabled: true,
};

function minorToAmount(value: unknown): number | undefined {
  if (value == null || value === '') return undefined;
  const minor = typeof value === 'bigint' ? Number(value) : Number(value);
  if (!Number.isFinite(minor)) return undefined;
  return minor / 100;
}

function resolveBookingTotalAmount(row: ApiRow): number {
  const fromMinor = minorToAmount(row.totalMinor);
  if (fromMinor != null) return fromMinor;
  const direct = Number(row.totalAmount ?? 0);
  return Number.isFinite(direct) ? direct : 0;
}

export function mapBookingAddonLines(items: unknown): BookingAddonLine[] {
  if (!Array.isArray(items)) return [];
  return (items as ApiRow[])
    .map((item) => {
      const name = String(item.name ?? '').trim();
      if (!name) return null;
      const unitRate = minorToAmount(item.unitRateMinor);
      const lineTotal = minorToAmount(item.totalMinor);
      return {
        equipmentId: item.equipmentId ? String(item.equipmentId) : undefined,
        name,
        quantity: Number(item.quantity ?? 1),
        fulfillmentType: String(item.fulfillmentType ?? 'RENT').toUpperCase() === 'SALE' ? 'SALE' as const : 'RENT' as const,
        packSize: Math.max(1, Number(item.packSize ?? 1) || 1),
        ...(unitRate != null ? { unitRate } : {}),
        ...(lineTotal != null ? { lineTotal } : {})
      };
    })
    .filter((line): line is BookingAddonLine => line != null);
}

export function mapApiNotification(n: ApiRow): Notification {
  const metadata = n.metadata;
  let bookingDetails;
  if (metadata && typeof metadata === 'object') {
    const row = metadata as ApiRow;
    const kind = row.kind;
    if (kind === 'BOOKING_CREATED' || kind === 'BOOKING_CANCELLED') {
      const courtImageFileId =
        typeof row.courtImageFileId === 'string' && row.courtImageFileId.length > 0
          ? row.courtImageFileId
          : undefined;
      bookingDetails = {
        kind,
        bookingId: String(row.bookingId ?? ''),
        courtName: String(row.courtName ?? 'Court'),
        courtImageUrl: courtImageFileId ? getFileContentUrl(courtImageFileId) : undefined,
        slotLabel: String(row.slotLabel ?? '—'),
        bookerName: String(row.bookerName ?? 'Member'),
        priceAmount: Number(row.priceAmount ?? 0),
        currencyCode: String(row.currencyCode ?? 'BHD'),
        cancelReason: typeof row.cancelReason === 'string' ? row.cancelReason : undefined
      };
    }
  }
  const category =
    n.channel === 'BOOKING'
      ? 'Booking'
      : n.channel === 'PAYMENT'
        ? 'Payment'
        : n.channel === 'MEMBER'
          ? 'Member'
          : 'System';
  return {
    notificationId: String(n.id),
    title: String(n.subject ?? 'Notification'),
    message: String(n.message ?? ''),
    category,
    isRead: Boolean(n.isRead),
    createdAt: String(n.createdAt ?? new Date().toISOString()),
    ...(category === 'Booking' ? { actionLabel: 'View Booking', actionRoute: '/bookings' } : {}),
    ...(bookingDetails ? { bookingDetails } : {})
  };
}

export function mapApiCourtRow(c: ApiRow): Court {
  const imageIds = Array.isArray((c.rules as ApiRow | undefined)?.images)
    ? ((c.rules as ApiRow).images as unknown[]).map(String)
    : [];
  const imageUrls = imageIds.map(getFileContentUrl);
  return {
    image: imageUrls[0],
    images: imageUrls,
    courtId: c.id as string,
    name: c.name as string,
    courtType: 'Padel',
    indoorOutdoor: c.isIndoor ? 'Indoor' : 'Outdoor',
    baseHourlyPrice: Number(c.basePrice ?? 0),
    status: (() => {
      const operationalStatus = (c.rules as ApiRow | undefined)?.operationalStatus;
      if (operationalStatus === 'Maintenance') return 'Maintenance';
      if (operationalStatus === 'Inactive') return 'Inactive';
      return c.isActive ? 'Active' : 'Inactive';
    })(),
    description: (c.surface as string) ?? '',
    facilities: Array.isArray((c.rules as ApiRow | undefined)?.facilities)
      ? ((c.rules as ApiRow).facilities as unknown[]).map(String)
      : [],
    privacyCurtainsAvailable: Boolean(c.privacyCurtainsAvailable),
    utilizationPercentage: 0,
    activeSlotsCount: 0,
    bookingsToday: 0
  };
}

export function mapCourtSlotsFromApi(
  apiCourts: ApiRow[],
  templateSettled: PromiseSettledResult<unknown>[],
  slotsSettled: PromiseSettledResult<unknown>[]
): CourtSlot[] {
  const mappedSlots: CourtSlot[] = [];
  apiCourts.forEach((court, idx) => {
    const tr = templateSettled[idx];
    const lr = slotsSettled[idx];
    if (tr.status === 'fulfilled' && Array.isArray(tr.value) && tr.value.length > 0) {
      (tr.value as ApiRow[]).forEach((t) => {
        mappedSlots.push({
          slotId: t.id as string,
          courtId: (t.courtId as string) ?? (court.id as string),
          label: `${t.startLocalTime} - ${t.endLocalTime}`,
          startTime: t.startLocalTime as string,
          endTime: t.endLocalTime as string,
          price: Number(t.priceMinor ?? 0) > 0 ? Number(t.priceMinor) / 100 : 0,
          isActive: t.isActive !== false,
          isBlocked: Boolean(t.isBlockedDefault),
          blockReason: t.blockReasonDefault ? String(t.blockReasonDefault) : undefined,
          slotTemplateId: t.id as string,
          dayOfWeek: Number(t.dayOfWeek ?? 0)
        });
      });
    } else if (lr.status === 'fulfilled' && Array.isArray(lr.value)) {
      (lr.value as ApiRow[]).forEach((s) => {
        mappedSlots.push({
          slotId: s.id as string,
          courtId: s.courtId as string,
          label: `${s.startTime} - ${s.endTime}`,
          startTime: s.startTime as string,
          endTime: s.endTime as string,
          price: Number(court.basePrice ?? 0),
          isActive: true,
          isBlocked: false
        });
      });
    }
  });
  return mappedSlots;
}

/** Map nested slotTemplates / slots from bootstrap courts payload. */
export function mapCourtSlotsFromBootstrapCourts(apiCourts: ApiRow[]): CourtSlot[] {
  const mappedSlots: CourtSlot[] = [];
  for (const court of apiCourts) {
    const templates = Array.isArray(court.slotTemplates) ? (court.slotTemplates as ApiRow[]) : [];
    if (templates.length > 0) {
      templates.forEach((t) => {
        mappedSlots.push({
          slotId: t.id as string,
          courtId: (t.courtId as string) ?? (court.id as string),
          label: `${t.startLocalTime} - ${t.endLocalTime}`,
          startTime: t.startLocalTime as string,
          endTime: t.endLocalTime as string,
          price: Number(t.priceMinor ?? 0) > 0 ? Number(t.priceMinor) / 100 : 0,
          isActive: t.isActive !== false,
          isBlocked: Boolean(t.isBlockedDefault),
          blockReason: t.blockReasonDefault ? String(t.blockReasonDefault) : undefined,
          slotTemplateId: t.id as string,
          dayOfWeek: Number(t.dayOfWeek ?? 0)
        });
      });
      continue;
    }
    const slots = Array.isArray(court.slots) ? (court.slots as ApiRow[]) : [];
    slots.forEach((s) => {
      mappedSlots.push({
        slotId: s.id as string,
        courtId: s.courtId as string,
        label: `${s.startTime} - ${s.endTime}`,
        startTime: s.startTime as string,
        endTime: s.endTime as string,
        price: Number(court.basePrice ?? 0),
        isActive: true,
        isBlocked: false
      });
    });
  }
  return mappedSlots;
}

export function mapApiBookings(rows: ApiRow[]): Booking[] {
  return rows.map((b): Booking => ({
    bookingId: b.id,
    memberId: b.userId,
    memberName: (b.user as ApiRow | undefined)?.fullName ?? 'Member',
    courtId: b.courtId,
    courtName: (b.court as ApiRow | undefined)?.name ?? 'Court',
    date: String(b.startTime).slice(0, 10),
    startTime: new Date(String(b.startTime)).toISOString().slice(11, 16),
    endTime: new Date(String(b.endTime)).toISOString().slice(11, 16),
    duration: Number(b.durationMinutes ?? 60) / 60,
    status: b.status === 'CANCELLED' ? 'Cancelled' : b.status === 'COMPLETED' ? 'Completed' : 'Confirmed',
    paymentStatus:
      b.paymentStatus === 'PENDING'
        ? 'Pending'
        : b.paymentStatus === 'FAILED'
          ? 'Failed'
          : b.paymentStatus === 'CANCELLED'
            ? 'Cancelled'
            : b.paymentStatus === 'REFUNDED'
              ? 'Refunded'
              : 'Confirmed',
    cancelReason: typeof b.cancelReason === 'string' ? b.cancelReason : undefined,
    totalAmount: resolveBookingTotalAmount(b),
    subtotalAmount: minorToAmount(b.subtotalMinor),
    discountAmount: minorToAmount(b.discountMinor),
    paymentMethod: (() => {
      const method = (b.payment as ApiRow | undefined)?.method;
      return typeof method === 'string' ? method : undefined;
    })(),
    addonLines: mapBookingAddonLines(b.addonItems),
    addonItems: Array.isArray(b.addonItems)
      ? (b.addonItems as ApiRow[]).map((item) => ({
          equipmentId: String(item.equipmentId ?? ''),
          quantity: Number(item.quantity ?? 1),
          fulfillmentType: String(item.fulfillmentType ?? 'RENT').toUpperCase() === 'SALE' ? 'SALE' : 'RENT' as const
        })).filter((item) => item.equipmentId)
      : [],
    addOns: Array.isArray(b.addonItems)
      ? (b.addonItems as ApiRow[]).map((item) => String(item.equipmentId ?? '')).filter(Boolean)
      : [],
    privacyCurtainsRequested: Boolean(b.privacyCurtainsRequested),
    notes: String(b.notes ?? ''),
    createdAt: String(b.createdAt).slice(0, 10)
  }));
}

export function mapApiMembers(rows: ApiRow[]): Member[] {
  return rows.map((m): Member => {
    const names = String(m.fullName ?? '').split(' ');
    const firstName = names[0] ?? 'User';
    const lastName = names.slice(1).join(' ') || 'Account';
    const memberships = Array.isArray(m.memberships) ? (m.memberships as ApiRow[]) : [];
    const activeMembership = memberships
      .filter((ms) => ms.expiresAt && new Date(String(ms.expiresAt)).getTime() > Date.now())
      .sort((a, b) => new Date(String(b.expiresAt)).getTime() - new Date(String(a.expiresAt)).getTime())[0];
    const planName = (activeMembership?.plan as ApiRow | undefined)?.name;
    const accountRole = m.role === 'GUEST' || m.role === 'CLUB_ADMIN' || m.role === 'MEMBER'
      ? m.role
      : 'MEMBER';
    const membershipType = accountRole === 'GUEST'
      ? 'Guest'
      : (typeof planName === 'string' && planName ? planName : 'Standard') as Member['membershipType'];
    const memberProfile = m.memberProfile as ApiRow | undefined;
    const status = accountRole === 'CLUB_ADMIN'
      ? 'Active'
      : memberProfile?.status === 'INACTIVE'
        ? 'Inactive'
        : memberProfile?.status === 'SUSPENDED'
          ? 'Suspended'
          : 'Active';
    const preferences = memberProfile?.preferences as ApiRow | undefined;
    return {
      memberId: m.id,
      firstName,
      lastName,
      fullName: (m.fullName as string) ?? `${firstName} ${lastName}`,
      email: m.email as string,
      phone: String(m.phone ?? preferences?.phone ?? ''),
      accountRole,
      membershipType,
      status,
      totalBookings: 0,
      joinedAt: (m.createdAt ?? new Date().toISOString()).slice(0, 10),
      totalSpent: 0
    };
  });
}

export function enrichMembersWithBookingStats(members: Member[], bookings: Booking[]): Member[] {
  if (!members.length) return members;
  const statsByMember = new Map<string, { totalBookings: number; totalSpent: number; lastBooking?: string }>();
  for (const booking of bookings) {
    if (!booking.memberId || booking.status === 'Cancelled') continue;
    const current = statsByMember.get(booking.memberId) ?? { totalBookings: 0, totalSpent: 0 };
    current.totalBookings += 1;
    if (!current.lastBooking || booking.date > current.lastBooking) {
      current.lastBooking = booking.date;
    }
    statsByMember.set(booking.memberId, current);
  }
  for (const booking of bookings) {
    if (!booking.memberId || booking.status === 'Cancelled' || booking.paymentStatus !== 'Confirmed') continue;
    const current = statsByMember.get(booking.memberId) ?? { totalBookings: 0, totalSpent: 0 };
    current.totalSpent += booking.totalAmount;
    statsByMember.set(booking.memberId, current);
  }
  return members.map((member) => {
    const stats = statsByMember.get(member.memberId);
    if (!stats) return member;
    return {
      ...member,
      totalBookings: stats.totalBookings,
      totalSpent: stats.totalSpent,
      ...(stats.lastBooking ? { lastBooking: stats.lastBooking } : {})
    };
  });
}

export function mapApiPayments(rows: ApiRow[]): Payment[] {
  return rows.map((p): Payment => ({
    paymentId: p.id,
    bookingId: p.bookingId ?? '',
    customerName: String(
      (p.customerName as string | undefined)
        ?? (p.user as ApiRow | undefined)?.fullName
        ?? ((p.booking as ApiRow | undefined)?.user as ApiRow | undefined)?.fullName
        ?? ''
    ),
    method: (p.method === 'CASH_ON_ARRIVAL' || p.method === 'CASH'
      ? 'Cash'
      : p.method === 'BENEFIT_GATEWAY'
        ? 'BENEFIT Gateway'
        : p.method === 'BENEFIT_PAY'
          ? 'BENEFIT Pay'
          : p.provider === 'BENEFIT_GATEWAY'
            ? 'BENEFIT Gateway'
            : p.provider === 'BENEFIT_PAY'
              ? 'BENEFIT Pay'
              : p.method === 'CARD'
                ? 'Card'
                : p.method === 'BANK_TRANSFER'
                  ? 'Bank Transfer'
                  : 'Online') as Payment['method'],
    amount: Number(p.amount ?? 0),
    status: p.status === 'PENDING'
      ? 'Pending'
      : p.status === 'FAILED'
        ? 'Failed'
        : p.status === 'CANCELLED'
          ? 'Cancelled'
          : p.status === 'REFUNDED'
            ? 'Refunded'
            : 'Confirmed',
    paidDate: p.paidAt ? String(p.paidAt).slice(0, 10) : undefined,
    transactionReference: String(p.providerRef ?? p.id),
    trackId: p.trackId ? String(p.trackId) : undefined,
    referenceNumber: p.referenceNumber ? String(p.referenceNumber) : undefined,
    gatewayTransactionId: p.gatewayTransactionId ? String(p.gatewayTransactionId) : undefined,
    gatewayPaymentId: p.gatewayPaymentId ? String(p.gatewayPaymentId) : undefined,
    transactionMeta: (p.gatewayMetadata as Record<string, unknown> | undefined)
      ?? (p.transactionMeta as Record<string, unknown> | undefined)
      ?? undefined,
    gatewayMetadata: (p.gatewayMetadata as Record<string, unknown> | undefined) ?? undefined,
    provider: p.provider ? String(p.provider) : undefined,
    createdAt: String(p.createdAt).slice(0, 10)
  }));
}

export function mapApiCoaches(rows: ApiRow[]): Coach[] {
  return rows.map((c): Coach => ({
    coachId: c.id,
    firstName: String(c.fullName ?? '').split(' ')[0] ?? 'Coach',
    lastName: String(c.fullName ?? '').split(' ').slice(1).join(' ') || '',
    fullName: (c.fullName as string) ?? 'Coach',
    email: (c.email as string) ?? '',
    phone: (c.phone as string) ?? '',
    specialization: Array.isArray(c.specialties) ? String((c.specialties as unknown[])[0] ?? 'Advanced Coaching') : 'Advanced Coaching',
    availability: Array.isArray(c.availability) && (c.availability as unknown[]).length > 0 ? 'Scheduled' : 'Available',
    status: c.status === 'INACTIVE' ? 'Inactive' : c.status === 'ON_LEAVE' ? 'On Leave' : 'Active',
    bio: (c.bio as string) ?? '',
    sessions: [],
    certifications: Array.isArray(c.certifications) ? (c.certifications as unknown[]).map(String) : [],
    joinedAt: String(c.createdAt ?? new Date().toISOString()).slice(0, 10)
  }));
}

export function mapApiEquipment(rows: ApiRow[]): Equipment[] {
  return rows.map((e): Equipment => ({
    equipmentId: e.id,
    code: typeof e.code === 'string' ? e.code : undefined,
    name: e.name as string,
    quantity: Number(e.quantityTotal ?? 0),
    inUse: Number(e.quantityInUseNow ?? e.quantityReserved ?? 0),
    available: Number(e.available ?? Math.max(0, Number(e.quantityTotal ?? 0) - Number(e.quantityInUseNow ?? e.quantityReserved ?? 0))),
    sessionRate: Number((Number(e.sessionRateMinor ?? 0) / 100).toFixed(2)),
    rentEnabled: e.rentEnabled !== false,
    saleEnabled: Boolean(e.saleEnabled),
    salePackSize: Math.max(1, Number(e.salePackSize ?? 1) || 1),
    salePackPrice: Number((Number(e.salePackPriceMinor ?? 0) / 100).toFixed(2)),
    currencyCode: typeof e.currencyCode === 'string' ? e.currencyCode : undefined,
    condition: (() => {
      const raw = String(e.condition ?? 'GOOD').toUpperCase();
      if (raw === 'EXCELLENT') return 'Excellent';
      if (raw === 'FAIR') return 'Fair';
      if (raw === 'POOR') return 'Poor';
      return 'Good';
    })(),
    status: e.status === 'INACTIVE' ? 'Inactive' : 'Active',
    lowStockThreshold: Number(e.lowStockThreshold ?? 0),
    notes: typeof e.notes === 'string' ? e.notes : undefined,
    image: typeof e.imageFileId === 'string' && e.imageFileId.length > 0 ? getFileContentUrl(e.imageFileId) : undefined
  }));
}

export function mapApiOffers(rows: ApiRow[]): Offer[] {
  return rows.map((row): Offer => ({
    offerId: row.id,
    title: row.title ?? '',
    discountType: row.discountType === 'FLAT' ? 'Flat' : 'Percentage',
    discountValue: row.discountType === 'FLAT'
      ? Number(row.discountValueMinor ?? 0) / 100
      : Number(row.discountPercentBps ?? 0) / 100,
    activeFromDate: String(row.activeFromDate).slice(0, 10),
    activeToDate: String(row.activeToDate).slice(0, 10),
    daysOfWeek: Array.isArray(row.daysOfWeek) ? row.daysOfWeek : [],
    timeWindows: Array.isArray(row.timeWindows) ? row.timeWindows : [],
    courtIds: Array.isArray(row.courts) ? (row.courts as ApiRow[]).map((c) => c.courtId as string) : [],
    status: row.status === 'ACTIVE' ? 'Active' : 'Inactive',
    priority: Number(row.priority ?? 1)
  }));
}

export function mapApiSettings(s: ApiRow, prev: ClubSettings): ClubSettings {
  const metadata = (s.metadata ?? {}) as ApiRow;
  return {
    ...prev,
    clubName: typeof metadata.clubName === 'string' ? metadata.clubName : prev.clubName,
    address: typeof metadata.address === 'string' ? metadata.address : prev.address,
    phone: typeof metadata.phone === 'string' ? metadata.phone : prev.phone,
    email: typeof metadata.email === 'string' ? metadata.email : prev.email,
    website: typeof metadata.website === 'string' ? metadata.website : prev.website,
    websiteLanguage: typeof metadata.websiteLanguage === 'string' ? metadata.websiteLanguage : prev.websiteLanguage,
    timezone: (s.timezone as string) ?? prev.timezone,
    currency: (s.currencyCode as string) ?? prev.currency,
    bookingLeadTime: Number(s.leadTimeMinutes ?? prev.bookingLeadTime),
    cancellationHours: Math.max(0, Math.round(Number(s.cancellationCutoffMinutes ?? (prev.cancellationHours * 60)) / 60)),
    maxBookingsPerMember: Number(s.maxActiveBookingsPerMember ?? prev.maxBookingsPerMember),
    autoConfirm: Boolean(s.autoConfirmBookings ?? prev.autoConfirm),
    emailNotifications: Boolean(metadata.emailNotifications ?? prev.emailNotifications),
    smsNotifications: Boolean(metadata.smsNotifications ?? prev.smsNotifications),
    overdueReminders: Boolean(metadata.overdueReminders ?? prev.overdueReminders),
    bookingsOpen: metadata.bookingsOpen === true,
    paymentCashOnArrivalEnabled: s.paymentCashOnArrivalEnabled !== false,
    paymentBenefitGatewayEnabled: s.paymentBenefitGatewayEnabled !== false,
    paymentBenefitPayEnabled: s.paymentBenefitPayEnabled !== false,
    paymentEazyGatewayEnabled: s.paymentEazyGatewayEnabled !== false,
    paymentApplePayEnabled: s.paymentApplePayEnabled !== false
  };
}

export function mapPartnerEnquiries(rows: ApiRow[]): PartnerEnquiry[] {
  return rows.map((row) => mapPartnerEnquiryRow(row as Record<string, unknown>));
}

export type CourtPricingSnapshot = {
  bands: Array<{
    label: string;
    startLocalTime: string;
    endLocalTime: string;
    tiers: Array<{ durationMinutes: number; priceMinor: string }>;
  }>;
};

export function mapCourtPricingFromBootstrapCourt(court: ApiRow): CourtPricingSnapshot | null {
  const rateBands = court.rateBands;
  if (!Array.isArray(rateBands) || rateBands.length === 0) return null;
  return {
    bands: (rateBands as ApiRow[]).map((band) => ({
      label: String(band.label ?? ''),
      startLocalTime: String(band.startLocalTime ?? ''),
      endLocalTime: String(band.endLocalTime ?? ''),
      tiers: Array.isArray(band.tiers)
        ? (band.tiers as ApiRow[]).map((tier) => ({
            durationMinutes: Number(tier.durationMinutes),
            priceMinor: String(tier.priceMinor ?? '0')
          }))
        : []
    }))
  };
}

export function mapCourtPricingMapFromBootstrapCourts(courts: ApiRow[]): Record<string, CourtPricingSnapshot> {
  const out: Record<string, CourtPricingSnapshot> = {};
  for (const court of courts) {
    const id = String(court.id ?? '');
    const pricing = mapCourtPricingFromBootstrapCourt(court);
    if (id && pricing) out[id] = pricing;
  }
  return out;
}
