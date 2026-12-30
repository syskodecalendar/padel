/**
 * Bootstrap data mirrored from local DB (padel_club_v4).
 * Passwords are reset on seed — only bcrypt hashes are stored here.
 */

export const CURRENCY_CODE = "BHD";

export const CLUB = {
  name: "Padel Club Bahrain",
  timezone: "Asia/Bahrain",
  currencyCode: CURRENCY_CODE,
  settings: {
    leadTimeMinutes: 120,
    cancellationCutoffMinutes: 1440,
    maxActiveBookingsPerMember: 5,
    autoConfirmBookings: true,
    taxRateBps: 0,
    metadata: {
      clubName: "Padel Club Bahrain",
      address: "Manama, Bahrain",
      phone: "+973 1700 0000",
      email: "hello@padelclub.local",
      website: "https://padelclub.local",
      websiteLanguage: "en",
      bookingsOpen: false,
      emailNotifications: true,
      smsNotifications: false,
      overdueReminders: true
    }
  }
};

/** Primary super admin (local: admin@padelclub.local). Login password after seed: Admin@123 */
export const PRIMARY_ADMIN = {
  email: "admin@padelclub.local",
  fullName: "Admin",
  password: "Admin@123",
  permissions: {
    pages: [
      "dashboard",
      "courts",
      "schedule",
      "bookings",
      "members",
      "admin_management",
      "payments",
      "equipment",
      "partner_enquiries",
      "offer_management",
      "reports",
      "notifications",
      "settings",
      "website_content",
      "tournaments",
      "loyalty",
      "feedback"
    ],
    roleLabel: "Super Admin"
  }
};

export const ALLOWED_DURATION_MINUTES = [60, 90, 120];

export const STANDARD_RATE_BANDS = [
  {
    label: "Day",
    startLocalTime: "10:00",
    endLocalTime: "15:00",
    sortOrder: 0,
    tiers: [
      { durationMinutes: 60, priceMinor: 1300 },
      { durationMinutes: 90, priceMinor: 1700 },
      { durationMinutes: 120, priceMinor: 2500 }
    ]
  },
  {
    label: "Evening",
    startLocalTime: "15:00",
    endLocalTime: "00:00",
    sortOrder: 1,
    tiers: [
      { durationMinutes: 60, priceMinor: 1600 },
      { durationMinutes: 90, priceMinor: 2000 },
      { durationMinutes: 120, priceMinor: 2800 }
    ]
  }
];

export const COURT_C_RATE_BANDS = [
  {
    label: "Day",
    startLocalTime: "10:00",
    endLocalTime: "15:00",
    sortOrder: 0,
    tiers: [
      { durationMinutes: 60, priceMinor: 1400 },
      { durationMinutes: 90, priceMinor: 1800 },
      { durationMinutes: 120, priceMinor: 2600 }
    ]
  },
  {
    label: "Evening",
    startLocalTime: "15:00",
    endLocalTime: "00:00",
    sortOrder: 1,
    tiers: [
      { durationMinutes: 60, priceMinor: 1700 },
      { durationMinutes: 90, priceMinor: 2000 },
      { durationMinutes: 120, priceMinor: 2800 }
    ]
  }
];

export const BOOKING_RULE = {
  advanceBookingHours: 2,
  cancellationCutoffHours: 24,
  guestPriceMultiplier: 1.2,
  maxGuestBookingsPerWeek: 2,
  memberPriorityHours: 24,
  isActive: true
};

export const COURT_DEFINITIONS = [
  {
    name: "Court A",
    surface: "Premium indoor padel court with professional lighting and panoramic glass walls.",
    basePriceMinor: 1300n,
    facilities: ["Lighting", "Air Conditioning", "Changing Room", "Ball Machine"],
    rateBands: STANDARD_RATE_BANDS
  },
  {
    name: "Court B (Center court)",
    surface: "Indoor court tuned for evening leagues and coaching sessions.",
    basePriceMinor: 1300n,
    facilities: ["Lighting", "Air Conditioning", "Seating Area", "Ball Machine"],
    rateBands: STANDARD_RATE_BANDS
  },
  {
    name: "Court C",
    surface: "Indoor court with partial cover feel and comfortable year-round play.",
    basePriceMinor: 1400n,
    facilities: ["Lighting", "Partial Cover", "Seating Area", "Changing Room"],
    rateBands: COURT_C_RATE_BANDS
  }
];

export const EQUIPMENT_DEFINITIONS = [
  {
    code: "racket",
    name: "Racket",
    quantityTotal: 20,
    sessionRateMinor: 500n,
    lowStockThreshold: 3,
    status: "ACTIVE",
    notes: "Racket rental add-on"
  },
  {
    code: "ball",
    name: "Ball",
    quantityTotal: 50,
    sessionRateMinor: 200n,
    lowStockThreshold: 5,
    status: "ACTIVE",
    notes: "Ball add-on"
  },
  {
    code: "towel",
    name: "Towel",
    quantityTotal: 30,
    sessionRateMinor: 100n,
    lowStockThreshold: 5,
    status: "INACTIVE",
    notes: "Towel add-on (inactive)"
  }
];

/** About page facility cards (local AboutFacilityItem rows). */
export const ABOUT_FACILITY_DEFINITIONS = [
  {
    title: "Locker System",
    description:
      "Secure lockers next to the courts so you can stash gear, change shoes, and keep valuables safe while you play. Daily lockers are available for drop-ins; members can opt for reserved units where offered.",
    sortOrder: 1
  },
  {
    title: "Coffee Shops",
    description:
      "Our café serves specialty coffee, cold drinks, and light bites in a relaxed lounge—ideal for warming up before a match or winding down with teammates afterward.",
    sortOrder: 2
  },
  {
    title: "Shower",
    description:
      "Our premium shower facilities offer a clean, refreshing space to recharge before or after your game—perfect for cooling down, freshening up, and getting match-ready in comfort.",
    sortOrder: 3
  }
];
