# Frontend Integration Queue (Strict)

## Batch 1 (Critical)

### 1) `apps/Admin Panel/src/pages/bookings/BookingsPage.tsx`
- **Current:** edit uses cancel + recreate.
- **Endpoint mapping:**
  - `PATCH /api/bookings/:id`
- **Request payload:**
  - `{ startTime, durationMinutes, status, paymentStatus, notes }`
- **Expected response mapping:**
  - updated booking DTO; then call `refreshData()`.

### 2) `apps/Admin Panel/src/api/client.ts`
- **Add method:** `patchBooking(id, payload)`
- **Endpoint mapping:** `PATCH /api/bookings/:id`

### 3) `apps/Admin Panel/src/context/AuthContext.tsx`
- **Current:** stale local session can survive failed `/auth/me`.
- **Contract mapping:**
  - `GET /api/auth/me` failure (`401`) must clear local auth state/storage.

### 4) `apps/Admin Panel/src/pages/auth/LoginPage.tsx`
- **Current:** stores email + password prefill in localStorage.
- **Change:** store only `{ email, rememberMe }` (never password).

### 5) `apps/padel-pro-management-os/src/api/client.js`
- **Current:** availability mock parser expects `dateId` while client sends `date`.
- **Contract mapping:**
  - canonical query `GET /api/bookings/availability?date=YYYY-MM-DD`
- **Change:** mock parser accepts `date`, fallback to `dateId`.

### 6) `apps/padel-pro-management-os/src/booking/context/BookingContext.tsx`
- **Current:** builds `startTime` from UI label string.
- **Contract mapping:**
  - `POST /api/bookings` requires machine-safe `startTime` ISO base.
- **Change:** derive from machine slot id (`HH:mm`) and format as `${date}T${hhmm}:00.000Z`.

### 7) `apps/padel-pro-management-os/src/booking/data.ts`
- **Current:** fallback slot ids are `s00`, `s01`, ...
- **Change:** fallback slot ids become machine times (`00:00`, `01:00`, ...), keeping labels for display.

### 8) `apps/padel-pro-management-os/src/context/AuthContext.jsx`
- **Current:** `/auth/me` failure leaves local auth untouched.
- **Contract mapping:**
  - failed session bootstrap must clear `isLoggedIn` and stored user.

---

## Batch 2 (Admin write integrations)

### 9) `apps/Admin Panel/src/api/client.ts`
- **Add methods + payloads:**
  - `getSettings()` -> `GET /api/settings`
  - `updateSettings(payload)` -> `PUT /api/settings`
  - `getOffers()` -> `GET /api/offers`
  - `createOffer(payload)` -> `POST /api/offers`
  - `updateOffer(id,payload)` -> `PUT /api/offers/:id`
  - `deleteOffer(id)` -> `DELETE /api/offers/:id`
  - `getPartnerEnquiries()` -> `GET /api/partner-enquiries`
  - `patchPartnerEnquiry(id,payload)` -> `PATCH /api/partner-enquiries/:id`
  - `getAdmins()` -> `GET /api/admin-management/admins`
  - `createAdmin(payload)` -> `POST /api/admin-management/admins`
  - `updateAdmin(id,payload)` -> `PATCH /api/admin-management/admins/:id`
  - `deactivateAdmin(id)` -> `DELETE /api/admin-management/admins/:id`
  - `markNotificationRead(id)` -> `PATCH /api/notifications/:id/read`
  - `markAllNotificationsRead()` -> `PATCH /api/notifications/read-all`

### 10) `apps/Admin Panel/src/context/AppDataContext.tsx`
- **Refresh additions:** settings, offers, partner enquiries, admin list, notification unread consistency.

### 11) Admin pages to wire writes
- `pages/settings/SettingsPage.tsx` -> `getSettings/updateSettings`
- `pages/offers/OffersPage.tsx` -> offers CRUD methods
- `pages/partner-enquiry/PartnerEnquiryPage.tsx` -> patch triage/status
- `pages/admin-management/AdminManagementPage.tsx` -> admins CRUD methods
- `pages/notifications/NotificationsPage.tsx` -> read/read-all endpoints

---

## Batch 3 (User history/settings)

### 12) `apps/padel-pro-management-os/src/pages/BookingHistoryPage.jsx`
- **Endpoint mapping:**
  - `GET /api/bookings` (me scope)
  - `POST /api/bookings/:id/cancel`
- **Payload:** `{ reason }` on cancel.

### 13) `apps/padel-pro-management-os/src/pages/SettingsPage.jsx`
- **Endpoint mapping:**
  - `PATCH /api/auth/me` for profile
  - `POST /api/auth/change-password` for password

---

## Batch 4 (DTO + regression)

### 14) DTO normalization
- Align enum labels and casing in frontend adapters:
  - booking status, payment status, offer status/type.
- Normalize money/date rendering from API primitives.

### 15) Regression checklist
- Admin: login, booking edit, schedule, payments, offers/admin/partner/settings/notifications.
- User: login bootstrap, booking create, history cancel, settings profile/password.
