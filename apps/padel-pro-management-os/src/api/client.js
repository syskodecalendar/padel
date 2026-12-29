import { isMockMode, mockLatencyMs } from "../config/runtime";
import {
  marketingAvailability,
  marketingAvailabilityByDate,
  marketingAboutFacilities,
  marketingBookingHistory,
  marketingCourts,
  marketingMockUser,
  marketingMockUsers
} from "../mocks/fixtures";
import { clearMockSession, readMockSession, writeMockSession } from "../mocks/session";

export const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";
const AUTH_PORTAL = "member";

function apiHeaders(extra = {}) {
  return { "content-type": "application/json", ...extra, "X-Auth-Portal": AUTH_PORTAL };
}

export function getFileContentUrl(fileId) {
  return `${API_BASE}/files/${encodeURIComponent(fileId)}/content`;
}
const MARKETING_DB_KEY = "padel_marketing_mock_db_v1";

function delay(ms = mockLatencyMs) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function formatApiError(error) {
  if (!error) return "Request failed";
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (typeof error.message === "string") return error.message;
  if (typeof error === "object") {
    const fieldErrors = error.fieldErrors ?? {};
    const formErrors = error.formErrors ?? [];
    const fieldMessages = Object.entries(fieldErrors).flatMap(([field, messages]) => (
      Array.isArray(messages) ? messages.map((message) => `${field}: ${message}`) : []
    ));
    if (fieldMessages.length > 0) return fieldMessages.join("; ");
    if (formErrors.length > 0) return formErrors.join("; ");
  }
  return "Request failed";
}

async function realApiRequest(path, options = {}) {
  const { headers: requestHeaders, ...rest } = options;
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...rest,
    headers: apiHeaders(requestHeaders ?? {})
  });

  if (response.status === 401 && path !== "/auth/refresh") {
    const payload = await response.json().catch(() => ({}));
    const errorCode = String(payload.code ?? "");
    const sessionCodes = new Set(["SESSION_EXPIRED", "INVALID_TOKEN", "UNAUTHORIZED"]);
    const shouldTryRefresh = !errorCode || sessionCodes.has(errorCode);

    if (shouldTryRefresh) {
      const refreshed = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: apiHeaders()
      });
      if (refreshed.ok) {
        return realApiRequest(path, options);
      }
    }

    const error = new Error(formatApiError(payload.error ?? payload ?? `API error (${response.status})`));
    if (payload.code) error.code = payload.code;
    if (payload.retryAfterSeconds != null) error.retryAfterSeconds = payload.retryAfterSeconds;
    if (payload.lockedUntil) error.lockedUntil = payload.lockedUntil;
    throw error;
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const error = new Error(formatApiError(payload.error ?? payload ?? `API error (${response.status})`));
    if (payload.code) error.code = payload.code;
    if (payload.retryAfterSeconds != null) error.retryAfterSeconds = payload.retryAfterSeconds;
    if (payload.lockedUntil) error.lockedUntil = payload.lockedUntil;
    throw error;
  }

  return response.json();
}

function parseLocalMinutes(localTime) {
  const [hours, minutes] = String(localTime).split(":").map(Number);
  return (Number.isNaN(hours) ? 0 : hours) * 60 + (Number.isNaN(minutes) ? 0 : minutes);
}

function currentLocalMinutesMock(timeZone = "Asia/Bahrain") {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(new Date());
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return hour * 60 + minute;
  } catch {
    const now = new Date();
    return now.getUTCHours() * 60 + now.getUTCMinutes();
  }
}

function todayDateKeyMock(timeZone = "Asia/Bahrain") {
  try {
    return new Date().toLocaleDateString("en-CA", { timeZone });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function buildMockStartTimes(date) {
  const rows = marketingAvailabilityByDate[date] ?? marketingAvailability;
  const byTime = new Map();
  const isToday = date === todayDateKeyMock();
  const nowMins = isToday ? currentLocalMinutesMock() : null;
  for (const row of rows) {
    const localTime = row.startTime;
    if (isToday && nowMins != null && parseLocalMinutes(localTime) <= nowMins) continue;
    const existing = byTime.get(localTime) ?? {
      localTime,
      label: localTime,
      startTimeIso: `${date}T${localTime}:00.000Z`,
      courtsAvailableCount: 0
    };
    existing.courtsAvailableCount += 1;
    byTime.set(localTime, existing);
  }
  return [...byTime.values()].sort((a, b) => a.localTime.localeCompare(b.localTime));
}

function buildMockDurations(startTime) {
  const durations = [60, 90, 120, 150, 180].map((minutes) => ({
    minutes,
    courtsAvailableCount: 1
  }));
  return { durations, maxDurationMinutes: 180 };
}

function buildMockDayFill(from, days) {
  const metrics = [];
  const base = new Date(`${from}T00:00:00.000Z`);
  for (let offset = 0; offset < days; offset += 1) {
    const date = new Date(base);
    date.setUTCDate(base.getUTCDate() + offset);
    const dateId = date.toISOString().slice(0, 10);
    const ratio = ((offset * 17 + 43) % 100) / 100;
    const totalSlots = 48;
    const bookedSlots = Math.round(totalSlots * ratio);
    metrics.push({
      date: dateId,
      totalSlots,
      bookedSlots,
      fillPercent: Math.round((bookedSlots / totalSlots) * 100)
    });
  }
  return { from, days, metrics };
}

const MOCK_BOOKABLE_EQUIPMENT = [
  { id: "mock-racket", code: "racket", name: "Racket", quantityAvailable: 20, sessionRateMinor: "500", currencyCode: "BHD", imageFileId: null, rentEnabled: true, saleEnabled: false, salePackSize: 1, salePackPriceMinor: "0" },
  { id: "mock-ball", code: "ball", name: "Ball", quantityAvailable: 50, sessionRateMinor: "200", currencyCode: "BHD", imageFileId: null, rentEnabled: true, saleEnabled: true, salePackSize: 4, salePackPriceMinor: "800" },
  { id: "mock-towel", code: "towel", name: "Towel", quantityAvailable: 30, sessionRateMinor: "100", currencyCode: "BHD", imageFileId: null, rentEnabled: true, saleEnabled: false, salePackSize: 1, salePackPriceMinor: "0" }
];

function buildMockCourts(durationMinutes) {
  return marketingCourts.map((court) => ({
    id: court.id,
    name: court.name,
    surface: court.surface,
    isIndoor: court.isIndoor,
    imageFileIds: [],
    indicativePriceMinor: String(Math.round((court.basePrice ?? 30) * 100)),
    currencyCode: "BHD"
  }));
}

function mockBookingWindowOptions(path) {
  const params = new URLSearchParams(path.split("?")[1] ?? "");
  const date = params.get("date") ?? "";
  const startTime = params.get("startTime");
  const durationMinutes = params.get("durationMinutes");
  const base = { date, timezone: "Asia/Bahrain" };
  const slotHasOffer = (startTimeIso) => {
    const hour = new Date(startTimeIso).getUTCHours();
    return hour >= 6 && hour < 10;
  };
  if (!startTime) {
    const startTimes = buildMockStartTimes(date);
    const slotsWithOffers = startTimes
      .filter((slot) => slot?.startTimeIso && slotHasOffer(slot.startTimeIso))
      .map((slot) => slot.localTime);
    return { ...base, startTimes, slotsWithOffers, courtsWithOffers: [] };
  }
  if (!durationMinutes) {
    return { ...base, startTime, ...buildMockDurations(startTime) };
  }
  const courts = buildMockCourts(Number(durationMinutes));
  const startTimeIso = `${date}T${startTime}:00.000Z`;
  const courtsWithOffers =
    slotHasOffer(startTimeIso) ? courts.map((court) => court.id) : [];
  return {
    ...base,
    startTime,
    durationMinutes: Number(durationMinutes),
    courts,
    slotsWithOffers: [],
    courtsWithOffers
  };
}

function requireMockSession() {
  const session = readMockSession();
  if (!session?.user) {
    throw new Error("Session expired");
  }
  return session.user;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function defaultMockDb() {
  return {
    users: clone(marketingMockUsers),
    bookings: clone(marketingBookingHistory)
  };
}

function readMockDb() {
  try {
    const raw = window.localStorage.getItem(MARKETING_DB_KEY);
    if (!raw) {
      const seeded = defaultMockDb();
      window.localStorage.setItem(MARKETING_DB_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw);
  } catch {
    return defaultMockDb();
  }
}

function writeMockDb(db) {
  window.localStorage.setItem(MARKETING_DB_KEY, JSON.stringify(db));
}

function generateId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function resetMarketingMockData() {
  window.localStorage.removeItem(MARKETING_DB_KEY);
}

async function mockApiRequest(path, options = {}) {
  await delay();

  if (path === "/courts") {
    return marketingCourts;
  }

  if (path.startsWith("/bookings/day-fill")) {
    const params = new URLSearchParams(path.split("?")[1] ?? "");
    const from = params.get("from") ?? new Date().toISOString().slice(0, 10);
    const days = Number(params.get("days") ?? 10);
    return buildMockDayFill(from, Number.isFinite(days) ? days : 10);
  }

  if (path.startsWith("/bookings/window-options")) {
    return mockBookingWindowOptions(path);
  }

  if (path === "/equipment/bookable") {
    return MOCK_BOOKABLE_EQUIPMENT;
  }

  if (path.startsWith("/bookings/availability")) {
    const dateMatch = path.match(/date=([^&]+)/);
    if (dateMatch) {
      return marketingAvailabilityByDate[decodeURIComponent(dateMatch[1])] ?? [];
    }
    const dateIdMatch = path.match(/dateId=([^&]+)/);
    if (dateIdMatch) {
      return marketingAvailabilityByDate[decodeURIComponent(dateIdMatch[1])] ?? [];
    }
    return marketingAvailability;
  }

  if (path === "/bookings" && options.method === "GET") {
    const db = readMockDb();
    return db.bookings;
  }

  const bookingByIdMatch = path.match(/^\/bookings\/([^/]+)$/);
  if (bookingByIdMatch && options.method === "GET") {
    const db = readMockDb();
    const bookingId = decodeURIComponent(bookingByIdMatch[1]);
    const booking = db.bookings.find((row) => row.id === bookingId);
    if (!booking) throw new Error("Booking not found");
    return booking;
  }

  if (path === "/bookings/quote" && options.method === "POST") {
    const payload = JSON.parse(options.body ?? "{}");
    const hours = Number(payload.durationMinutes ?? 60) / 60;
    const base = hours * 30;
    const addonLines = Array.isArray(payload.addonItems)
      ? payload.addonItems.map((row) => {
        const equipment = MOCK_BOOKABLE_EQUIPMENT.find((item) => item.id === row.equipmentId);
        const fulfillmentType = String(row?.fulfillmentType ?? "RENT").toUpperCase() === "SALE" ? "SALE" : "RENT";
        const quantity = Number(row?.quantity ?? 0);
        const packSize = Math.max(1, Number(equipment?.salePackSize ?? 1) || 1);
        const unitRateMinor = fulfillmentType === "SALE"
          ? (equipment?.salePackPriceMinor ?? "0")
          : (equipment?.sessionRateMinor ?? "500");
        const lineTotalMinor = fulfillmentType === "SALE"
          ? String(Math.round(Number(unitRateMinor) * quantity))
          : String(Math.round(Number(unitRateMinor) * quantity));
        return {
          equipmentId: row.equipmentId,
          name: equipment?.name ?? "Add-on",
          fulfillmentType,
          packSize: fulfillmentType === "SALE" ? packSize : 1,
          quantity,
          unitRateMinor,
          lineTotalMinor,
          availableQuantity: fulfillmentType === "SALE"
            ? Math.floor(Number(equipment?.quantityAvailable ?? 0) / packSize)
            : equipment?.quantityAvailable ?? 0
        };
      })
      : [];
    const addon = addonLines.reduce((sum, line) => sum + Number(line.lineTotalMinor) / 100, 0);
    const startHour = payload.startTime ? new Date(payload.startTime).getUTCHours() : 12;
    const mockOfferApplies = startHour >= 6 && startHour < 10;
    const discountMinor = mockOfferApplies ? Math.round(base * 100 * 0.2) : 0;
    const subtotalMinor = Math.round(base * 100);
    const addonMinor = Math.round(addon * 100);
    const totalMinor = Math.max(0, subtotalMinor + addonMinor - discountMinor);
    const total = totalMinor / 100;
    const addonAvailability = MOCK_BOOKABLE_EQUIPMENT.map((item) => {
      const packSize = Math.max(1, Number(item.salePackSize ?? 1) || 1);
      const free = Number(item.quantityAvailable ?? item.available ?? 0);
      return {
        equipmentId: item.id,
        name: item.name,
        availableQuantity: item.rentEnabled === false ? 0 : free,
        availableRentQuantity: item.rentEnabled === false ? 0 : free,
        availableSalePacks: item.saleEnabled ? Math.floor(free / packSize) : 0,
        rentEnabled: item.rentEnabled !== false,
        saleEnabled: Boolean(item.saleEnabled),
        salePackSize: packSize,
        reservedInWindow: 0,
        quantityTotal: item.quantityTotal,
        sessionRateMinor: item.sessionRateMinor,
        salePackPriceMinor: item.salePackPriceMinor,
        currencyCode: item.currencyCode ?? "BHD"
      };
    });
    return {
      currencyCode: "BHD",
      subtotalMinor: String(subtotalMinor),
      addonMinor: String(addonMinor),
      discountMinor: String(discountMinor),
      totalMinor: String(totalMinor),
      totalAmount: total,
      addonLines,
      addonAvailability,
      appliedOffer: mockOfferApplies
        ? {
            id: "mock-offer-morning",
            title: "Morning special (20% off court)",
            discountType: "PERCENTAGE",
            discountPercentBps: 2000,
            discountMinor: String(discountMinor)
          }
        : null
    };
  }

  if (path === "/bookings" && options.method === "POST") {
    const db = readMockDb();
    const payload = JSON.parse(options.body ?? "{}");
    const booking = {
      id: generateId("m-bk"),
      courtName: payload.courtName,
      slotLabel: payload.slotLabel,
      dateLabel: payload.dateLabel,
      totalAmount: payload.totalAmount,
      status: "CONFIRMED"
    };
    db.bookings.unshift(booking);
    writeMockDb(db);
    return booking;
  }

  if (path === "/auth/me") {
    if (options.method === "PATCH") {
      const session = requireMockSession();
      const payload = JSON.parse(options.body ?? "{}");
      const db = readMockDb();
      const user = db.users.find((candidate) => candidate.id === session.id);
      if (!user) throw new Error("Session expired");
      if (payload.fullName) user.fullName = String(payload.fullName).trim();
      if (payload.email) {
        const email = String(payload.email).trim().toLowerCase();
        if (db.users.some((candidate) => candidate.id !== user.id && candidate.email.toLowerCase() === email)) {
          const error = new Error("An account with this email already exists. Please log in instead.");
          error.code = "EMAIL_EXISTS";
          throw error;
        }
        user.email = email;
      }
      writeMockDb(db);
      const safeUser = { id: user.id, fullName: user.fullName, email: user.email, role: user.role };
      writeMockSession({ user: safeUser });
      return { user: safeUser };
    }
    return { user: requireMockSession() };
  }

  if (path === "/auth/email-change/send-otp" && options.method === "POST") {
    const session = requireMockSession();
    const payload = JSON.parse(options.body ?? "{}");
    const newEmail = String(payload.newEmail ?? "").trim().toLowerCase();
    if (!newEmail) throw new Error("Enter a valid email.");
    if (newEmail === String(session.email ?? "").toLowerCase()) {
      const error = new Error("New email must be different from your current email.");
      error.code = "EMAIL_UNCHANGED";
      throw error;
    }
    const db = readMockDb();
    if (db.users.some((candidate) => candidate.id !== session.id && candidate.email.toLowerCase() === newEmail)) {
      const error = new Error("An account with this email already exists. Please log in instead.");
      error.code = "EMAIL_EXISTS";
      throw error;
    }
    return { ok: true, retryAfterSeconds: 60 };
  }

  if (path === "/auth/email-change/verify" && options.method === "POST") {
    const session = requireMockSession();
    const payload = JSON.parse(options.body ?? "{}");
    const newEmail = String(payload.newEmail ?? "").trim().toLowerCase();
    if (!/^\d{6}$/.test(String(payload.code ?? ""))) {
      throw new Error("Enter the 6-digit code from your email.");
    }
    const db = readMockDb();
    const user = db.users.find((candidate) => candidate.id === session.id);
    if (!user) throw new Error("Session expired");
    if (db.users.some((candidate) => candidate.id !== user.id && candidate.email.toLowerCase() === newEmail)) {
      const error = new Error("An account with this email already exists. Please log in instead.");
      error.code = "EMAIL_EXISTS";
      throw error;
    }
    user.email = newEmail;
    if (payload.fullName) user.fullName = String(payload.fullName).trim();
    writeMockDb(db);
    const safeUser = { id: user.id, fullName: user.fullName, email: user.email, role: user.role };
    writeMockSession({ user: safeUser });
    return { user: safeUser };
  }

  if (path === "/auth/login" && options.method === "POST") {
    const payload = JSON.parse(options.body ?? "{}");
    const db = readMockDb();
    const user = db.users.find((candidate) => candidate.email.toLowerCase() === String(payload.email ?? "").toLowerCase());
    if (!user || user.password !== payload.password) {
      throw new Error("Invalid credentials");
    }
    const safeUser = { id: user.id, fullName: user.fullName, email: user.email, role: user.role };
    writeMockSession({ user: safeUser });
    return { user: safeUser };
  }

  if (
    (path === "/auth/register/send-otp" || path === "/auth/register/resend-otp")
    && options.method === "POST"
  ) {
    const payload = JSON.parse(options.body ?? "{}");
    const db = readMockDb();
    const email = String(payload.email ?? "").trim().toLowerCase();
    if (!email || !payload.fullName) {
      throw new Error("Enter your name and a valid email.");
    }
    if (db.users.some((candidate) => candidate.email.toLowerCase() === email)) {
      const error = new Error("An account with this email already exists. Please log in instead.");
      error.code = "EMAIL_EXISTS";
      throw error;
    }
    return { ok: true, retryAfterSeconds: 60 };
  }

  if (path === "/auth/register/verify-otp" && options.method === "POST") {
    const payload = JSON.parse(options.body ?? "{}");
    const email = String(payload.email ?? "").trim().toLowerCase();
    if (!email) {
      throw new Error("Enter a valid email.");
    }
    if (!/^\d{6}$/.test(String(payload.code ?? ""))) {
      throw new Error("Enter the 6-digit code from your email.");
    }
    const db = readMockDb();
    if (db.users.some((candidate) => candidate.email.toLowerCase() === email)) {
      const error = new Error("An account with this email already exists. Please log in instead.");
      error.code = "EMAIL_EXISTS";
      throw error;
    }
    const registrationToken = `mock-reg-${email}-${Date.now()}`;
    return { registrationToken };
  }

  if (path === "/auth/register/complete" && options.method === "POST") {
    const payload = JSON.parse(options.body ?? "{}");
    const db = readMockDb();
    if (!payload.registrationToken || !payload.password || String(payload.password).length < 8) {
      throw new Error("Use a password with at least 8 characters.");
    }
    const token = String(payload.registrationToken);
    const emailMatch = token.match(/^mock-reg-(.+)-\d+$/);
    const email = emailMatch ? emailMatch[1] : `mock-${Date.now()}@example.test`;
    if (db.users.some((candidate) => candidate.email.toLowerCase() === email)) {
      const error = new Error("An account with this email already exists. Please log in instead.");
      error.code = "EMAIL_EXISTS";
      throw error;
    }
    const created = {
      id: generateId("mock-member"),
      fullName: marketingMockUser.fullName,
      email,
      role: "MEMBER",
      password: payload.password
    };
    db.users.push(created);
    writeMockDb(db);
    const safeUser = {
      id: created.id,
      fullName: created.fullName,
      email: created.email,
      role: created.role
    };
    writeMockSession({ user: safeUser });
    return { code: "AUTHENTICATED", user: safeUser };
  }

  if (path === "/auth/register/verify" && options.method === "POST") {
    const payload = JSON.parse(options.body ?? "{}");
    const db = readMockDb();
    const email = String(payload.email ?? "").trim().toLowerCase();
    if (!email || !payload.password || String(payload.password).length < 8) {
      throw new Error("Use a valid email and password with at least 8 characters.");
    }
    if (!/^\d{6}$/.test(String(payload.code ?? ""))) {
      throw new Error("Enter the 6-digit code from your email.");
    }
    if (db.users.some((candidate) => candidate.email.toLowerCase() === email)) {
      const error = new Error("An account with this email already exists. Please log in instead.");
      error.code = "EMAIL_EXISTS";
      throw error;
    }
    const created = {
      id: generateId("mock-member"),
      fullName: payload.fullName ?? marketingMockUser.fullName,
      email,
      role: "MEMBER",
      password: payload.password
    };
    db.users.push(created);
    writeMockDb(db);
    const safeUser = {
      id: created.id,
      fullName: created.fullName,
      email: created.email,
      role: created.role
    };
    writeMockSession({ user: safeUser });
    return { code: "AUTHENTICATED", user: safeUser };
  }

  if (path === "/auth/register" && options.method === "POST") {
    const payload = JSON.parse(options.body ?? "{}");
    const db = readMockDb();
    if (!payload.email || !payload.password || String(payload.password).length < 8) {
      throw new Error("Use a valid email and password with at least 8 characters.");
    }
    if (db.users.some((candidate) => candidate.email.toLowerCase() === payload.email.toLowerCase())) {
      const error = new Error("An account with this email already exists. Please log in instead.");
      error.code = "EMAIL_EXISTS";
      throw error;
    }
    const created = {
      id: generateId("mock-member"),
      fullName: payload.fullName ?? marketingMockUser.fullName,
      email: payload.email,
      role: "MEMBER",
      password: payload.password
    };
    db.users.push(created);
    writeMockDb(db);
    const safeUser = { id: created.id, fullName: created.fullName, email: created.email, role: created.role };
    writeMockSession({ user: safeUser });
    return { user: safeUser };
  }

  if (path === "/auth/forgot-password/send-otp" && options.method === "POST") {
    return { ok: true, retryAfterSeconds: 60 };
  }

  if (path === "/auth/forgot-password/verify-otp" && options.method === "POST") {
    const payload = JSON.parse(options.body ?? "{}");
    const email = String(payload.email ?? "").trim().toLowerCase();
    if (!email) throw new Error("Enter a valid email.");
    if (!/^\d{6}$/.test(String(payload.code ?? ""))) {
      throw new Error("Enter the 6-digit code from your email.");
    }
    return { resetToken: `mock-reset-${email}-${Date.now()}` };
  }

  if (path === "/auth/reset-password/complete" && options.method === "POST") {
    const payload = JSON.parse(options.body ?? "{}");
    if (!payload.resetToken || !payload.newPassword || String(payload.newPassword).length < 8) {
      throw new Error("Use a password with at least 8 characters.");
    }
    return { ok: true };
  }

  if (path === "/auth/logout" && options.method === "POST") {
    clearMockSession();
    return { ok: true };
  }

  if (path === "/offers/hints" && options.method === "POST") {
    const payload = JSON.parse(options.body ?? "{}");
    const slots = Array.isArray(payload.slots) ? payload.slots : [];
    const courtIds = Array.isArray(payload.courtIds) ? payload.courtIds : [];
    const slotHasOffer = (startTimeIso) => {
      const hour = new Date(startTimeIso).getUTCHours();
      return hour >= 6 && hour < 10;
    };
    const slotsWithOffers = slots
      .filter((slot) => slot?.startTimeIso && slotHasOffer(slot.startTimeIso))
      .map((slot) => slot.id ?? slot.localTime);
    let courtsWithOffers = [];
    if (courtIds.length > 0 && slots.length === 1 && slots[0]?.startTimeIso && slotHasOffer(slots[0].startTimeIso)) {
      courtsWithOffers = courtIds;
    }
    return { slotsWithOffers, courtsWithOffers };
  }

  if (path === "/about-facilities" && (!options.method || options.method === "GET")) {
    return marketingAboutFacilities;
  }

  if (path === "/partner-enquiries" && options.method === "POST") {
    const payload = JSON.parse(options.body ?? "{}");
    return {
      id: generateId("m-pe"),
      clubId: null,
      name: payload.name,
      company: payload.company ?? null,
      email: payload.email,
      phone: payload.phone ?? null,
      sponsorshipGoal: payload.sponsorshipGoal,
      status: "NEW",
      submittedAt: new Date().toISOString(),
      updates: []
    };
  }

  return {};
}

export function apiRequest(path, options = {}) {
  return isMockMode ? mockApiRequest(path, options) : realApiRequest(path, options);
}

export const authApi = {
  login(email, password) {
    return apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
  },
  registerSendOtp(data) {
    return apiRequest("/auth/register/send-otp", {
      method: "POST",
      body: JSON.stringify(data)
    });
  },
  registerResendOtp(data) {
    return apiRequest("/auth/register/resend-otp", {
      method: "POST",
      body: JSON.stringify(data)
    });
  },
  registerVerify(data) {
    return apiRequest("/auth/register/verify", {
      method: "POST",
      body: JSON.stringify(data)
    });
  },
  registerVerifyOtp(data) {
    return apiRequest("/auth/register/verify-otp", {
      method: "POST",
      body: JSON.stringify(data)
    });
  },
  registerComplete(data) {
    return apiRequest("/auth/register/complete", {
      method: "POST",
      body: JSON.stringify(data)
    });
  },
  forgotPasswordSendOtp(email) {
    return apiRequest("/auth/forgot-password/send-otp", {
      method: "POST",
      body: JSON.stringify({ email })
    });
  },
  forgotPasswordVerifyOtp(data) {
    return apiRequest("/auth/forgot-password/verify-otp", {
      method: "POST",
      body: JSON.stringify(data)
    });
  },
  resetPasswordComplete(data) {
    return apiRequest("/auth/reset-password/complete", {
      method: "POST",
      body: JSON.stringify(data)
    });
  },
  resetPasswordWithOtp(data) {
    return apiRequest("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(data)
    });
  },
  logout() {
    return apiRequest("/auth/logout", { method: "POST" });
  },
  me() {
    return apiRequest("/auth/me");
  },
  updateMe(payload) {
    return apiRequest("/auth/me", {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
  },
  changePassword(payload) {
    return apiRequest("/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },
  emailChangeSendOtp(payload) {
    return apiRequest("/auth/email-change/send-otp", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },
  emailChangeVerify(payload) {
    return apiRequest("/auth/email-change/verify", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }
};

export const bookingApi = {
  getCourts() {
    return apiRequest("/courts");
  },
  getAvailability(date) {
    return apiRequest(`/bookings/availability?date=${encodeURIComponent(date)}`);
  },
  getDayFill({ from, days = 10 }) {
    const params = new URLSearchParams({ from, days: String(days) });
    return apiRequest(`/bookings/day-fill?${params.toString()}`);
  },
  getBookableEquipment() {
    return apiRequest("/equipment/bookable");
  },
  getWindowOptions({ date, startTime, durationMinutes }) {
    const params = new URLSearchParams({ date });
    if (startTime) params.set("startTime", startTime);
    if (durationMinutes != null) params.set("durationMinutes", String(durationMinutes));
    return apiRequest(`/bookings/window-options?${params.toString()}`);
  },
  quoteBooking(payload) {
    return apiRequest("/bookings/quote", { method: "POST", body: JSON.stringify(payload) });
  },
  createBooking(payload, headers = {}) {
    return apiRequest("/bookings", {
      method: "POST",
      body: JSON.stringify(payload),
      headers
    });
  },
  listBookings() {
    return apiRequest("/bookings", { method: "GET" });
  },
  getBooking(id) {
    const safeId = encodeURIComponent(id);
    return apiRequest(`/bookings/${safeId}`, { method: "GET" });
  },
  abandonCheckout(payload) {
    return apiRequest("/bookings/abandon", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },
  cancelBooking(id, reason) {
    const safeId = encodeURIComponent(id);
    return apiRequest(`/bookings/${safeId}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason: reason ?? "Cancelled by member" })
    });
  },
  releaseUnpaidBooking(id) {
    const safeId = encodeURIComponent(id);
    return apiRequest(`/bookings/${safeId}/release-unpaid`, { method: "POST" });
  },
  getOfferHints(payload) {
    return apiRequest("/offers/hints", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }
};

export const benefitPaymentApi = {
  getAvailableProviders() {
    return apiRequest(`/payments/available-providers?_=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
    })
  },
  cancelPendingCheckout(paymentId) {
    const safeId = encodeURIComponent(paymentId)
    return apiRequest(`/payments/checkout/${safeId}/cancel`, { method: 'POST' })
  },
  initGateway(checkoutRef, idempotencyKey) {
    const headers = idempotencyKey ? { 'x-idempotency-key': idempotencyKey } : {}
    const body = typeof checkoutRef === 'string'
      ? { bookingId: checkoutRef }
      : checkoutRef
    return apiRequest('/payments/benefit-gateway/init', {
      method: 'POST',
      body: JSON.stringify(body),
      headers
    })
  },
  initEazyGateway(checkoutRef, idempotencyKey) {
    const headers = idempotencyKey ? { 'x-idempotency-key': idempotencyKey } : {}
    const body = typeof checkoutRef === 'string'
      ? { bookingId: checkoutRef }
      : checkoutRef
    return apiRequest('/payments/eazy-gateway/init', {
      method: 'POST',
      body: JSON.stringify(body),
      headers
    })
  },
  initApplePay(checkoutRef, idempotencyKey) {
    const headers = idempotencyKey ? { 'x-idempotency-key': idempotencyKey } : {}
    const body = typeof checkoutRef === 'string'
      ? { bookingId: checkoutRef }
      : checkoutRef
    return apiRequest('/payments/apple-pay/init', {
      method: 'POST',
      body: JSON.stringify(body),
      headers
    })
  },
  /** @deprecated use initGateway */
  init(bookingId, idempotencyKey) {
    return this.initGateway(bookingId, idempotencyKey)
  },
  createBenefitPaySession(checkoutRef, idempotencyKey) {
    const headers = idempotencyKey ? { 'x-idempotency-key': idempotencyKey } : {}
    const body = typeof checkoutRef === 'string'
      ? { bookingId: checkoutRef }
      : checkoutRef
    return apiRequest('/payments/benefit-pay/session', {
      method: 'POST',
      body: JSON.stringify(body),
      headers
    })
  },
  verifyBenefitPay(checkoutRef, idempotencyKey) {
    const headers = idempotencyKey ? { 'x-idempotency-key': idempotencyKey } : {}
    const body = typeof checkoutRef === 'string'
      ? { bookingId: checkoutRef }
      : checkoutRef
    return apiRequest('/payments/benefit-pay/verify', {
      method: 'POST',
      body: JSON.stringify(body),
      headers
    })
  },
  getStatus(lookupId) {
    return apiRequest(`/payments/status/${encodeURIComponent(lookupId)}`, { method: 'GET' })
  }
}

export const eazyPaymentApi = {
  initGateway: (checkoutRef, idempotencyKey) => benefitPaymentApi.initEazyGateway(checkoutRef, idempotencyKey),
  getStatus: (trackId) => benefitPaymentApi.getStatus(trackId)
}

export const partnerEnquiryApi = {
  submit(payload) {
    return apiRequest("/partner-enquiries", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }
};

export const contentApi = {
  getAboutFacilities() {
    return apiRequest("/about-facilities");
  },
  getPublicClubSettings() {
    return apiRequest("/settings/public");
  }
};
