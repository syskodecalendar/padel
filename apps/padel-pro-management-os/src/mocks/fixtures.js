export const marketingMockUser = {
  id: "mock-member-1",
  fullName: "Demo Player",
  email: "demo@padelclub.local",
  role: "MEMBER"
};

export const marketingMockUsers = [
  {
    id: "mock-member-1",
    fullName: "Demo Player",
    email: "demo@padelclub.local",
    role: "MEMBER",
    password: "demo1234"
  }
];

export const marketingCourts = [
  { id: "mk-court-1", name: "Center Court", surface: "Mondo Pro Turf", isIndoor: true, basePrice: 34 },
  { id: "mk-court-2", name: "Sky Arena 02", surface: "Weatherproof Pro Flex", isIndoor: false, basePrice: 30 },
  { id: "mk-court-3", name: "Vault 03", surface: "Tournament Blue", isIndoor: true, basePrice: 28 }
];

export const marketingAvailability = [
  {
    id: "slot-0600",
    startTime: "06:00",
    isPeak: false,
    capacity: 4,
    court: { basePrice: 30 }
  },
  {
    id: "slot-1100",
    startTime: "11:00",
    isPeak: false,
    capacity: 4,
    court: { basePrice: 30 }
  },
  {
    id: "slot-1230",
    startTime: "12:30",
    isPeak: false,
    capacity: 3,
    court: { basePrice: 30 }
  },
  {
    id: "slot-1830",
    startTime: "18:30",
    isPeak: true,
    capacity: 2,
    court: { basePrice: 36 }
  },
  {
    id: "slot-2000",
    startTime: "20:00",
    isPeak: true,
    capacity: 1,
    court: { basePrice: 40 }
  }
];

export const marketingAvailabilityByDate = {
  today: marketingAvailability,
  d1: marketingAvailability.slice(0, 3),
  d2: [],
  d3: marketingAvailability.slice(1),
  d4: marketingAvailability
};

export const marketingAboutFacilities = [
  {
    id: "mock-facility-1",
    title: "Locker System",
    description:
      "Secure lockers next to the courts so you can stash gear, change shoes, and keep valuables safe while you play. Daily lockers are available for drop-ins; members can opt for reserved units where offered.",
    imageFileId: null,
    sortOrder: 0,
    isPublished: true
  },
  {
    id: "mock-facility-2",
    title: "Coffee Shops",
    description:
      "Our café serves specialty coffee, cold drinks, and light bites in a relaxed lounge—ideal for warming up before a match or winding down with teammates afterward.",
    imageFileId: null,
    sortOrder: 1,
    isPublished: true
  },
  {
    id: "mock-facility-3",
    title: "Other Facilities",
    description:
      "Beyond the courts you will find changing rooms with showers, convenient parking, and space to stretch or cool down between sets—everything you need for a full match-day experience.",
    imageFileId: null,
    sortOrder: 2,
    isPublished: true
  }
];

export const marketingBookingHistory = [
  {
    id: "m-bk-001",
    courtName: "Center Court",
    slotLabel: "11:00",
    dateLabel: "24 Oct",
    totalAmount: 52,
    status: "CONFIRMED"
  }
];
