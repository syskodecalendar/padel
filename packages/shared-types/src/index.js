import { z } from "zod";

const addonItemSchema = z.object({
  equipmentId: z.string().uuid(),
  quantity: z.number().int().min(1).default(1),
  fulfillmentType: z.enum(["RENT", "SALE"]).default("RENT")
});

export const bookingCreateSchema = z.object({
  courtId: z.string().uuid(),
  startTime: z.string().datetime(),
  durationMinutes: z.number().int().min(60).max(180),
  /** Optional when CLUB_ADMIN + memberId — server fills from member profile. */
  playerName: z.string().min(2).optional(),
  playerEmail: z.string().email().optional(),
  memberId: z.string().uuid().nullable().optional(),
  guestVerified: z.boolean().default(false),
  notes: z.string().max(2000).optional(),
  offerId: z.string().uuid().optional(),
  /** Admin-only ad-hoc court discount (10–100%). Rejected for non-admins in the route. */
  adminDiscountPercent: z.number().int().min(10).max(100).optional(),
  addonItems: z.array(addonItemSchema).optional(),
  privacyCurtainsRequested: z.boolean().optional(),
  paymentMethod: z.enum(["ONLINE", "CASH_ON_ARRIVAL"]).default("ONLINE"),
  onlinePaymentProvider: z.enum(["BENEFIT_GATEWAY", "BENEFIT_PAY", "EAZY_GATEWAY", "APPLE_PAY"]).optional(),
  customerSource: z
    .enum(["INSTAGRAM", "GOOGLE", "REFERRAL", "WALK_IN", "WHATSAPP", "OTHER"])
    .optional()
});

export const bookingPatchSchema = z.object({
  startTime: z.string().datetime().optional(),
  durationMinutes: z.number().int().min(60).max(180).optional(),
  status: z.enum(["CONFIRMED", "CANCELLED", "COMPLETED", "NO_SHOW"]).optional(),
  paymentStatus: z.enum(["PENDING", "CONFIRMED", "FAILED", "CANCELLED", "REFUNDED"]).optional(),
  customerSource: z
    .enum(["INSTAGRAM", "GOOGLE", "REFERRAL", "WALK_IN", "WHATSAPP", "OTHER"])
    .optional(),
  notes: z.string().max(2000).optional(),
  cancelReason: z.string().max(500).optional(),
  addonItems: z.array(addonItemSchema).optional(),
  privacyCurtainsRequested: z.boolean().optional()
});

export const bookingQuoteSchema = z.object({
  courtId: z.string().uuid(),
  startTime: z.string().datetime().optional(),
  durationMinutes: z.number().int().min(60).max(180).default(60),
  addonItems: z.array(addonItemSchema).optional(),
  offerId: z.string().uuid().optional(),
  /** Admin-only ad-hoc court discount (10–100%). Rejected for non-admins in the route. */
  adminDiscountPercent: z.number().int().min(10).max(100).optional(),
  /** Booking ids are `BKNG-DDMMYY-XXXX` (not UUIDs); see allocateBookingId. */
  excludeBookingId: z.string().min(1).optional()
});

export const bookingCancelSchema = z.object({
  reason: z.string().min(3).max(500).optional()
});

export const bookingAdminCancelSchema = z.object({
  reason: z.string().trim().min(3).max(500)
});

export const availabilityQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});

const localTimeSchema = z.string().regex(/^\d{2}:\d{2}$/);

export const bookingDayFillQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  days: z.coerce.number().int().min(1).max(31).default(10)
});

export const bookingWindowQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: localTimeSchema.optional(),
  durationMinutes: z.coerce.number().int().min(60).max(180).optional()
}).superRefine((value, ctx) => {
  if (value.durationMinutes != null && !value.startTime) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "startTime is required when durationMinutes is provided",
      path: ["startTime"]
    });
  }
});

export const scheduleBlockCreateSchema = z.object({
  courtId: z.string().uuid(),
  blockDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slotTemplateId: z.string().uuid().optional(),
  reason: z.string().max(500).optional()
});

export const courtWriteSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(120, "Name must be at most 120 characters"),
  surface: z
    .string()
    .trim()
    .min(1, "Surface is required")
    .max(200, "Surface must be at most 200 characters")
    .optional(),
  basePrice: z.coerce
    .number({ invalid_type_error: "Base price must be a number" })
    .finite("Base price must be a finite number")
    .positive("Base price must be greater than zero")
    .max(99_999, "Base price is too large"),
  isIndoor: z.boolean().optional(),
  privacyCurtainsAvailable: z.boolean().optional(),
  isActive: z.boolean().optional(),
  rules: z.record(z.unknown()).optional()
});

export const courtSlotTemplateSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startLocalTime: z.string(),
  endLocalTime: z.string(),
  isActive: z.boolean().optional(),
  isBlockedDefault: z.boolean().optional(),
  blockReasonDefault: z.string().optional(),
  priceMinor: z.number().int().nonnegative().optional()
});

export const courtOperationalSlotSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string(),
  endTime: z.string(),
  isPeak: z.boolean().optional(),
  capacity: z.number().int().positive().optional()
});

export const courtScheduleSyncSchema = z.object({
  slots: z.array(courtOperationalSlotSchema),
  templates: z.array(courtSlotTemplateSchema)
});

const localTimePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const courtRateTierSchema = z.object({
  durationMinutes: z.number().int().refine((m) => m % 30 === 0 && m >= 60 && m <= 180, {
    message: "durationMinutes must be 60–180 and a multiple of 30"
  }),
  priceMinor: z.number().int().positive(),
  currencyCode: z.string().min(3).max(3).optional()
});

export const courtRateBandSchema = z.object({
  label: z.string().trim().min(1).max(80),
  startLocalTime: z.string().regex(localTimePattern, "startLocalTime must be HH:mm"),
  endLocalTime: z.string().regex(/^(([01]\d|2[0-3]):([0-5]\d)|00:00)$/, "endLocalTime must be HH:mm or 00:00"),
  sortOrder: z.number().int().nonnegative().optional(),
  isActive: z.boolean().optional(),
  tiers: z.array(courtRateTierSchema).min(1)
});

export const courtPricingPutSchema = z.object({
  allowedDurationMinutes: z.array(z.number().int().positive()).min(1).optional(),
  bands: z.array(courtRateBandSchema).min(1),
  blockedSlotStarts: z.array(z.string()).optional()
});

export const equipmentWriteSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1).max(64).optional(),
  quantityTotal: z.number().int().nonnegative(),
  quantityReserved: z.number().int().nonnegative().optional(),
  sessionRate: z.number().nonnegative().optional(),
  rentEnabled: z.boolean().optional(),
  saleEnabled: z.boolean().optional(),
  salePackSize: z.number().int().min(1).optional(),
  salePackPrice: z.number().nonnegative().optional(),
  currencyCode: z.string().min(3).max(3).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  condition: z.string().optional(),
  lowStockThreshold: z.number().int().nonnegative().optional(),
  notes: z.string().max(2000).optional()
});

export const equipmentBookableQuerySchema = z.object({
  status: z.enum(["ACTIVE", "INACTIVE"]).optional()
});

export const offerWriteSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  discountType: z.enum(["FLAT", "PERCENTAGE"]),
  discountValue: z.number().positive(),
  activeFromDate: z.string(),
  activeToDate: z.string(),
  daysOfWeek: z.array(z.string()).min(1),
  timeWindows: z.array(z.object({ startTime: z.string(), endTime: z.string() })).min(1),
  courtIds: z.array(z.string().uuid()).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  priority: z.number().int().optional()
});

export const offerApplicableQuerySchema = z.object({
  courtId: z.string().uuid(),
  startTime: z.string().datetime()
});

export const offerHintsSchema = z.object({
  slots: z
    .array(
      z.object({
        id: z.string().min(1),
        startTimeIso: z.string().min(1)
      })
    )
    .optional()
    .default([]),
  courtIds: z.array(z.string().uuid()).optional().default([])
});

export const partnerEnquiryCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  company: z.string().trim().max(200).optional().nullable(),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(40).optional().nullable(),
  sponsorshipGoal: z.string().trim().min(10).max(4000),
  clubId: z.string().uuid().optional().nullable(),
  captchaToken: z.string().trim().min(1).optional()
});

export const partnerEnquiryPatchSchema = z.object({
  status: z.enum(["NEW", "REVIEWED", "CONTACTED", "REJECTED"]).optional(),
  adminNotes: z.string().trim().max(4000).nullable().optional()
});

export const aboutFacilityCreateSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(10).max(2000),
  isPublished: z.boolean().optional()
});

export const aboutFacilityPatchSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(10).max(2000).optional(),
  imageFileId: z.string().uuid().nullable().optional(),
  isPublished: z.boolean().optional(),
  sortOrder: z.number().int().nonnegative().optional()
});

export const aboutFacilityReorderSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1)
});

export const memberWriteSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(40).optional().nullable(),
  skillLevel: z.string().max(64).optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional()
});

export const memberPatchSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(40).optional().nullable(),
  skillLevel: z.string().max(64).optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional()
});

export const memberProfilePatchSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  skillLevel: z.string().max(64).optional().nullable(),
  preferences: z.record(z.unknown()).optional()
});

export const guestWriteSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  emailVerified: z.boolean().optional(),
  restrictions: z.record(z.unknown()).optional()
});

export const coachWriteSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().optional().nullable(),
  phone: z.string().max(40).optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  bio: z.string().max(4000).optional().nullable(),
  specialties: z.array(z.string()).optional(),
  certifications: z.array(z.string()).optional()
});

export const coachAvailabilityWriteSchema = z.object({
  courtId: z.string().uuid().optional().nullable(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().min(1),
  endTime: z.string().min(1)
});

export const coachSessionWriteSchema = z.object({
  coachId: z.string().uuid(),
  bookingId: z.string().min(1),
  sessionType: z.string().max(64).optional(),
  notes: z.string().max(2000).optional().nullable()
});

export const paymentCreateSchema = z.object({
  bookingId: z.string().min(1)
});

export const benefitInitSchema = z.object({
  bookingId: z.string().min(1).optional(),
  paymentId: z.string().uuid().optional()
}).refine((v) => Boolean(v.bookingId || v.paymentId), {
  message: "bookingId or paymentId is required"
});

export const benefitGatewayInitSchema = benefitInitSchema;

export const eazyGatewayInitSchema = benefitInitSchema;
export const applePayInitSchema = benefitInitSchema;

export const benefitPaySessionSchema = z.object({
  bookingId: z.string().min(1).optional(),
  paymentId: z.string().uuid().optional()
}).refine((v) => Boolean(v.bookingId || v.paymentId), {
  message: "bookingId or paymentId is required"
});

export const benefitPayVerifySchema = z.object({
  bookingId: z.string().min(1).optional(),
  paymentId: z.string().uuid().optional()
}).refine((v) => Boolean(v.bookingId || v.paymentId), {
  message: "bookingId or paymentId is required"
});

export const paymentStatusPatchSchema = z.object({
  status: z.enum(["PENDING", "CONFIRMED", "FAILED", "CANCELLED", "REFUNDED"]),
  reason: z.string().max(500).optional().nullable(),
  transactionMeta: z.record(z.unknown()).optional()
});

export const registerSendOtpSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(2).max(120),
  skillLevel: z.string().max(64).optional(),
  phone: z.string().trim().min(5).max(40).optional()
});

export const registerResendOtpSchema = registerSendOtpSchema;

export const registerVerifyOtpOnlySchema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/)
});

export const registerCompleteSchema = z.object({
  registrationToken: z.string().min(1),
  password: z.string().min(8).max(128)
});

export const registerVerifyOtpSchema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  skillLevel: z.string().max(64).optional(),
  phone: z.string().trim().min(5).max(40).optional()
});

export const forgotPasswordSendOtpSchema = z.object({
  email: z.string().email()
});

export const forgotPasswordVerifyOtpSchema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/)
});

export const resetPasswordCompleteSchema = z.object({
  resetToken: z.string().min(1),
  newPassword: z.string().min(8).max(128)
});

export const resetPasswordOtpSchema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/),
  newPassword: z.string().min(8).max(128)
});

export const emailChangeSendOtpSchema = z.object({
  newEmail: z.string().email()
});

export const emailChangeVerifyOtpSchema = z.object({
  newEmail: z.string().email(),
  code: z.string().regex(/^\d{6}$/),
  fullName: z.string().min(2).max(120).optional()
});

const fileMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/x-png",
  "image/webp",
  "application/pdf",
  "text/csv"
];

export const fileOwnerTypes = [
  "USER_AVATAR",
  "COURT_IMAGE",
  "EQUIPMENT_IMAGE",
  "ABOUT_FACILITY_IMAGE"
];

const safeFilenameSchema = z
  .string()
  .min(1)
  .max(255)
  .refine(
    (name) =>
      !name.includes("\0") &&
      !name.includes("/") &&
      !name.includes("\\") &&
      !name.includes("..") &&
      name === name.trim(),
    { message: "Invalid filename" }
  );

export const fileUploadSchema = z.object({
  filename: safeFilenameSchema,
  mimeType: z.enum(fileMimeTypes),
  base64Data: z.string().min(1),
  ownerType: z.enum(fileOwnerTypes),
  ownerId: z.string().uuid(),
  purpose: z.string().max(64).optional().nullable(),
  visibility: z.enum(["PRIVATE", "PUBLIC"]).optional()
});

export const settingsWriteSchema = z.object({
  clubName: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  website: z.string().optional(),
  websiteLanguage: z.string().optional(),
  timezone: z.string().optional(),
  currencyCode: z.string().optional(),
  leadTimeMinutes: z.number().int().nonnegative().optional(),
  cancellationCutoffMinutes: z.number().int().nonnegative().optional(),
  maxActiveBookingsPerMember: z.number().int().nonnegative().optional(),
  autoConfirmBookings: z.boolean().optional(),
  emailNotifications: z.boolean().optional(),
  smsNotifications: z.boolean().optional(),
  overdueReminders: z.boolean().optional(),
  bookingsOpen: z.boolean().optional(),
  paymentCashOnArrivalEnabled: z.boolean().optional(),
  paymentBenefitGatewayEnabled: z.boolean().optional(),
  paymentBenefitPayEnabled: z.boolean().optional(),
  paymentEazyGatewayEnabled: z.boolean().optional(),
  paymentApplePayEnabled: z.boolean().optional(),
  taxRateBps: z.number().int().min(0).max(10000).optional()
});

export const reportQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  courtIds: z.union([z.string().uuid(), z.array(z.string().uuid())]).optional(),
  bookingStatus: z.union([z.string(), z.array(z.string())]).optional(),
  paymentStatus: z.union([z.string(), z.array(z.string())]).optional(),
  paymentMethod: z.union([z.string(), z.array(z.string())]).optional(),
  search: z.string().max(200).optional(),
  sort: z.string().max(64).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(50),
  sheets: z.union([z.string(), z.array(z.string())]).optional()
});

export const bookingAbandonSchema = z.object({
  sessionId: z.string().max(128).optional(),
  email: z.string().email().optional(),
  courtId: z.string().uuid().optional(),
  startTime: z.string().datetime().optional(),
  lastStep: z.string().max(64).optional(),
  payload: z.record(z.unknown()).optional()
});
