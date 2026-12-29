export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  phone: string;
  avatar?: string;
  createdAt: string;
  /** From API: null = unrestricted pages; [] = account-only */
  adminPageKeys?: string[] | null;
  adminRoleLabel?: string | null;
  adminAccountStatus?: 'ACTIVE' | 'INACTIVE' | null;
  /** null = unrestricted (super admin); otherwise explicit report scopes from API */
  adminReportScopes?: string[] | null;
}

export type CourtType = 'Padel' | 'Tennis' | 'Squash' | 'Pickleball';
export type IndoorOutdoor = 'Indoor' | 'Outdoor' | 'Covered';
export type CourtStatus = 'Active' | 'Inactive' | 'Maintenance';

export interface Court {
  courtId: string;
  name: string;
  courtType: CourtType;
  indoorOutdoor: IndoorOutdoor;
  baseHourlyPrice: number;
  status: CourtStatus;
  description: string;
  facilities: string[];
  privacyCurtainsAvailable: boolean;
  image?: string;
  images?: string[];
  utilizationPercentage: number;
  activeSlotsCount: number;
  bookingsToday: number;
}

export interface CourtSlot {
  slotId: string;
  courtId: string;
  label: string;
  startTime: string;
  endTime: string;
  price: number;
  isActive: boolean;
  isBlocked: boolean;
  blockReason?: string;
  /** Present when this row comes from `CourtSlotTemplate` (schedule blocks). */
  slotTemplateId?: string;
  /** UTC weekday (0–6) for template rows; used to filter schedule block UI. */
  dayOfWeek?: number;
}

export type BookingStatus = 'Confirmed' | 'Cancelled' | 'Completed';
export type PaymentStatus = 'Pending' | 'Confirmed' | 'Cancelled' | 'Failed' | 'Refunded';

export interface BookingAddonLine {
  equipmentId?: string;
  name: string;
  quantity: number;
  fulfillmentType?: 'RENT' | 'SALE';
  packSize?: number;
  unitRate?: number;
  lineTotal?: number;
}

export interface Booking {
  bookingId: string;
  memberId: string;
  memberName: string;
  courtId: string;
  courtName: string;
  date: string;
  startTime: string;
  endTime: string;
  duration: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  totalAmount: number;
  /** Court subtotal before discount, major units. */
  subtotalAmount?: number;
  /** Discount applied to court subtotal, major units. */
  discountAmount?: number;
  paymentMethod?: 'ONLINE' | 'CASH_ON_ARRIVAL' | string;
  addOns: string[];
  addonLines?: BookingAddonLine[];
  addonItems?: { equipmentId: string; quantity: number; fulfillmentType?: 'RENT' | 'SALE' }[];
  privacyCurtainsRequested?: boolean;
  notes?: string;
  cancelReason?: string;
  createdAt: string;
}

export type PaymentMethod = 'Card' | 'Cash' | 'Bank Transfer' | 'Online' | 'BenefitPay' | 'BENEFIT Gateway' | 'BENEFIT Pay';

export interface Payment {
  paymentId: string;
  bookingId: string;
  customerName: string;
  method: PaymentMethod;
  amount: number;
  status: PaymentStatus;
  paidDate?: string;
  transactionReference: string;
  trackId?: string;
  referenceNumber?: string;
  provider?: string;
  gatewayTransactionId?: string;
  gatewayPaymentId?: string;
  transactionMeta?: Record<string, unknown>;
  gatewayMetadata?: Record<string, unknown>;
  createdAt: string;
}

export type MembershipType = 'Standard' | 'Premium' | 'VIP' | 'Guest';
export type MemberStatus = 'Active' | 'Inactive' | 'Suspended';
export type AccountRole = 'MEMBER' | 'GUEST' | 'CLUB_ADMIN';

export interface Member {
  memberId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  accountRole: AccountRole;
  membershipType: MembershipType;
  status: MemberStatus;
  totalBookings: number;
  lastBooking?: string;
  joinedAt: string;
  notes?: string;
  totalSpent: number;
}

export type CoachSpecialization = 'Beginner Training' | 'Advanced Coaching' | 'Youth Programs' | 'Tournament Prep' | 'Fitness & Conditioning';
export type CoachStatus = 'Active' | 'Inactive' | 'On Leave';

export interface CoachSession {
  date: string;
  time: string;
  courtName: string;
  memberName: string;
}

export interface Coach {
  coachId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  specialization: CoachSpecialization;
  availability: string;
  status: CoachStatus;
  bio: string;
  sessions: CoachSession[];
  certifications: string[];
  joinedAt: string;
}

export type EquipmentCondition = 'Excellent' | 'Good' | 'Fair' | 'Poor';
export type EquipmentStatus = 'Active' | 'Inactive';

export interface Equipment {
  equipmentId: string;
  code?: string;
  name: string;
  quantity: number;
  inUse: number;
  available: number;
  sessionRate: number;
  rentEnabled?: boolean;
  saleEnabled?: boolean;
  salePackSize?: number;
  salePackPrice?: number;
  currencyCode?: string;
  condition: EquipmentCondition;
  status: EquipmentStatus;
  notes?: string;
  image?: string;
  lowStockThreshold: number;
}

export type NotificationCategory = 'Booking' | 'Payment' | 'System' | 'Member';

export type BookingNotificationKind = 'BOOKING_CREATED' | 'BOOKING_CANCELLED';

export interface BookingNotificationDetails {
  kind: BookingNotificationKind;
  bookingId: string;
  courtName: string;
  courtImageUrl?: string;
  slotLabel: string;
  bookerName: string;
  priceAmount: number;
  currencyCode: string;
  cancelReason?: string;
}

export interface Notification {
  notificationId: string;
  title: string;
  message: string;
  category: NotificationCategory;
  isRead: boolean;
  createdAt: string;
  actionLabel?: string;
  actionRoute?: string;
  bookingDetails?: BookingNotificationDetails;
}

export interface AboutFacilityItem {
  id: string;
  title: string;
  description: string;
  imageFileId?: string | null;
  sortOrder: number;
  isPublished: boolean;
}

export interface ClubSettings {
  clubName: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  /** Default locale for the public website and member-facing UI. */
  websiteLanguage: string;
  currency: string;
  timezone: string;
  bookingLeadTime: number;
  cancellationHours: number;
  maxBookingsPerMember: number;
  autoConfirm: boolean;
  emailNotifications: boolean;
  smsNotifications: boolean;
  overdueReminders: boolean;
  /** When false, members can browse but cannot confirm bookings online. */
  bookingsOpen: boolean;
  paymentCashOnArrivalEnabled: boolean;
  paymentBenefitGatewayEnabled: boolean;
  paymentBenefitPayEnabled: boolean;
  paymentEazyGatewayEnabled: boolean;
  paymentApplePayEnabled: boolean;
}

export interface CourtUtilization {
  courtName: string;
  utilization: number;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

export type EnquiryStatus = 'New' | 'Reviewed' | 'Contacted' | 'Rejected';

export interface PartnerEnquiryUpdate {
  id: string;
  fromStatus: string;
  toStatus: string;
  notes?: string;
  createdAt: string;
}

export interface PartnerEnquiry {
  enquiryId: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  sponsorshipGoal: string;
  status: EnquiryStatus;
  submittedAt: string;
  adminNotes?: string;
  updates?: PartnerEnquiryUpdate[];
}

export type OfferDiscountType = 'Percentage' | 'Flat';
export type OfferStatus = 'Active' | 'Inactive';
export type WeekdayKey = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export interface OfferTimeWindow {
  startTime: string;
  endTime: string;
}

export interface Offer {
  offerId: string;
  title: string;
  description?: string;
  discountType: OfferDiscountType;
  discountValue: number;
  activeFromDate: string;
  activeToDate: string;
  daysOfWeek: WeekdayKey[];
  timeWindows: OfferTimeWindow[];
  courtIds: string[];
  status: OfferStatus;
  priority: number;
}
