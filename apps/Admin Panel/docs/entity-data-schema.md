# Admin Panel entity data schema

This document describes every domain entity surfaced in the Admin Panel: TypeScript shapes in `src/types/index.ts`, how forms collect input, how tables/cards/drawers display output, and how those fields map to API payloads and Prisma models in `apps/api`.

**Sources:** `src/types/index.ts`, `src/context/AppDataContext.tsx`, `src/context/AuthContext.tsx`, page components under `src/pages/`, and `apps/api/prisma/schema.prisma`.

---

## Entity relationship overview

```mermaid
erDiagram
  Club ||--o| ClubSettings : has
  Club ||--o{ Court : owns
  Club ||--o{ Offer : owns
  Club ||--o{ PartnerEnquiry : receives
  Club ||--o{ AdminPermission : scopes

  User ||--o| MemberProfile : has
  User ||--o| AdminPermission : has
  User ||--o{ Booking : makes
  User ||--o{ Notification : receives
  User ||--o{ FileAsset : uploads

  Court ||--o{ CourtSlot : defines
  Court ||--o{ Booking : hosts
  Court ||--o{ OfferCourt : targeted_by
  Court ||--o{ SlotBlock : blocked_on

  Booking ||--o| Payment : settles
  Booking ||--o{ BookingAddon : includes
  Booking ||--o{ CoachSession : coached

  Equipment ||--o{ BookingAddon : referenced_by
  Equipment ||--o{ InventoryReservation : reserved

  Offer ||--o{ OfferTimeWindow : windows
  Offer ||--o{ OfferCourt : courts

  Coach ||--o{ CoachSession : leads
  Coach ||--o{ CoachAvailability : schedules

  PartnerEnquiry ||--o{ PartnerEnquiryUpdate : history
```

**Hydration:** `AppDataProvider` loads bookings, courts, court slots, payments, members, coaches, equipment, notifications, settings, partner enquiries, and offers. Admin users, schedule blocks, and report aggregates are loaded per page. The signed-in admin profile lives in `AuthProvider`.

---

## Cross-cutting: `FileAsset`

Images and avatars are not embedded as base64 in entity rows. Uploads go to `POST /api/files/upload`; persisted rows link via file IDs and are read through `GET /api/files/:id/content`.

| Purpose | Owner type (upload) | Linked from |
| --- | --- | --- |
| Court gallery | `COURT_IMAGE` | `Court.rules.images[]` (JSON) |
| Equipment photo | `EQUIPMENT_IMAGE` | Equipment `imageFileId` (API DTO) |
| Admin avatar | `USER_AVATAR` | User avatar file on profile |

---

## Signed-in admin (`User`)

**TypeScript (`User`):** `id`, `name`, `email`, `role`, `phone`, optional `avatar`, `createdAt`.

**Context:** `AuthContext` only (not `AppDataContext`).

### Form inputs

| Field | Control | Required | Persisted |
| --- | --- | --- | --- |
| `email` | email | yes | yes (`User.email`) |
| `password` | password | yes (login) | session only |
| `rememberMe` | checkbox | no | client storage |
| Profile `name` | text | yes | yes (`fullName`) |
| Profile `email` | email | yes | yes |
| Avatar | file | no | yes (`FileAsset` + avatar file id) |
| `phone`, `role` | text | — | **disabled**; not sent |
| Password change | current / new / confirm | yes | `PATCH` password endpoint |

### Display output

Account summary card: `avatar` or initials, `name`, `email`, `role`, truncated `id`, `createdAt`. Login page has no entity list.

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `name` | `fullName` | `User.fullName` |
| `email` | `email` | `User.email` |
| `role` | `role` | `User.role` (`CLUB_ADMIN`, etc.) |
| `avatar` | upload + `avatarFileId` | `FileAsset` |

---

## Admin user (`AdminUser`)

**Page-local type** in `AdminManagementPage.tsx` (not exported from `types/index.ts`): `adminId`, `fullName`, `email`, `phone`, `role`, `status`, `permissions[]`, `createdAt`, optional `lastLogin`.

**Relations:** `User` + `AdminPermission` (scoped to `Club`).

### Form inputs

| Field | Control | Required | Persisted |
| --- | --- | --- | --- |
| `fullName` | text | yes | yes |
| `email` | email | yes | yes |
| `status` | Active / Inactive | yes | yes (`AdminPermission.status`) |
| `permissions` | checkboxes (page list) | ≥1 | yes (`AdminPermission.permissions` JSON) |
| `phone`, `role` | text | — | **disabled**; not sent |

Deactivate uses `deactivateAdmin(id)`, not a form save.

### Display output

Stat cards: total, active, inactive. Table: `adminId`, `fullName`, `email` + `phone`, `role`, permission count, `status`. Drawer: profile fields, `permissions[]` chips, `createdAt`, `lastLogin`.

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `adminId` | `id` | `User.id` |
| `fullName`, `email` | same | `User.*` |
| `status` | `ACTIVE` / `INACTIVE` | `AdminPermission.status` |
| `permissions` | string array | `AdminPermission.permissions` |
| `role` | display from API | `User.role` (not editable in UI) |
| `phone` | — | not stored in admin UI path |
| `lastLogin` | `lastLoginAt` | session/audit (when provided) |

---

## Member (`Member`)

**TypeScript:** `memberId`, `firstName`, `lastName`, `fullName`, `email`, `phone`, `membershipType`, `status`, `totalBookings`, optional `lastBooking`, `joinedAt`, optional `notes`, `totalSpent`.

**Enums:** `MembershipType` = Standard | Premium | VIP | Guest; `MemberStatus` = Active | Inactive | Suspended.

**Relations:** underlying `User` + `MemberProfile`; bookings via `memberId` → `Booking.userId`; payments via member bookings → `Payment.bookingId`.

### Form inputs

| Field | Control | Required | Persisted |
| --- | --- | --- | --- |
| `firstName`, `lastName` | text | yes | merged to `fullName` |
| `email` | email | yes | yes |
| `phone` | tel | no | yes (`MemberProfile.preferences.phone`) |
| `status` | select | — | **disabled**; not sent |

### Display output

Stat cards: totals by status, new this month (`joinedAt`). Table: `memberId`, `fullName`, `email` + `phone`, `totalBookings`, `lastBooking`, `status`. Drawer: profile metrics; recent bookings (`courtName`, date, time, `totalAmount`); related payments (`paymentId`, `method`, `amount`, `status`).

### Hydration defaults (`AppDataContext`)

`membershipType` = Standard; `status` = Active; `totalBookings` / `totalSpent` = 0; `lastBooking` usually unset; name split from `fullName`.

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `memberId` | `id` | `User.id` |
| `fullName` | `fullName` | `User.fullName` |
| `email` | `email` | `User.email` |
| `phone` | `phone` | `MemberProfile.preferences` JSON |
| `joinedAt` | `createdAt` | `User.createdAt` |

---

## Court (`Court`) and court slot (`CourtSlot`)

**Court type:** `courtId`, `name`, `courtType`, `indoorOutdoor`, `baseHourlyPrice`, `status`, `description`, `facilities[]`, optional `image` / `images[]`, `utilizationPercentage`, `activeSlotsCount`, `bookingsToday`.

**CourtSlot type:** `slotId`, `courtId`, `label`, `startTime`, `endTime`, `price`, `isActive`, `isBlocked`, optional `blockReason`.

**Enums:** `CourtType`, `IndoorOutdoor`, `CourtStatus` = Active | Inactive | Maintenance.

**Relations:** slots per court; bookings on `courtId`; offers via `Offer.courtIds`; schedule blocks on court + date.

### Form inputs (court drawer)

| Field | Control | Required | Persisted |
| --- | --- | --- | --- |
| `name` | text | yes | `Court.name` |
| `description` | textarea | no | `Court.surface` |
| `facilities` | chips + custom | no | `Court.rules.facilities` |
| Images | file (≤8) | no | upload + `rules.images` |
| Slot rows | period, time range | yes (on save) | `CourtSlot` rows (7 days × row) |
| Slot `price`, `isBlocked` | number / toggle | — | **disabled** in UI; not in slot API payload |
| Footer `status` | Active / Inactive / Maintenance | — | not in court update payload as enum |

Form state may hold `courtType`, `indoorOutdoor`, `baseHourlyPrice` without dedicated controls in the drawer.

### Display output

Court cards: `images` / `image`, `name`, `status`, `facilities` (first 3 + overflow). Detail drawer: gallery, `description`, `facilities`, `status`; slot chips with time, `price`, availability vs bookings on selected date (`courtId`, overlap with `startTime`/`endTime`, `status`).

### Hydration defaults

`courtType` = Padel; `facilities` = []; utilization / slot counts / bookings today = 0; slot `price` from parent `basePrice`; `isBlocked` = false until schedule data applied on Schedule page.

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `courtId` | `id` | `Court.id` |
| `name` | `name` | `Court.name` |
| `description` | `surface` | `Court.surface` |
| `baseHourlyPrice` | `basePrice` | `Court.basePrice` |
| `indoorOutdoor` | `isIndoor` | `Court.isIndoor` |
| `status` | `isActive` (inferred) | `Court.isActive` |
| `facilities`, images | `rules` JSON | `Court.rules` |
| Slot timing | `dayOfWeek`, `startTime`, `endTime`, `isPeak`, `capacity` | `CourtSlot.*` |

---

## Booking (`Booking`)

**TypeScript:** `bookingId`, `memberId`, `memberName`, `courtId`, `courtName`, `date`, `startTime`, `endTime`, `duration`, `status`, `paymentStatus`, `totalAmount`, `addOns[]`, optional `notes`, `createdAt`.

**Enums:** `BookingStatus` = Confirmed | Cancelled | Completed; `PaymentStatus` = Confirmed | Cancelled | Failed.

**Relations:** `User` (member), `Court`, optional `Payment`, optional `BookingAddon` → `Equipment`, optional `CoachSession`.

### Form inputs

| Field | Control | Required | Persisted |
| --- | --- | --- | --- |
| Member picker | search | yes (create) | `memberId` / `playerName` / `playerEmail` on create |
| Court picker | search | yes (create) | `courtId` on create |
| `date` | date | yes | via `startTime` ISO on create |
| `startTime`, `duration` | slot chips | yes | `startTime`, `durationMinutes` |
| Equipment add-ons | search + qty | no | **UI only**; not in save payload |
| `notes` | textarea | no | yes (edit) → `Booking.notes` (not `cancelReason`) |
| `status`, `paymentStatus` | checkboxes | edit only | yes (edit) |

Create does not resend `memberId`/`courtId` on edit. Cancel: `cancelBooking(id, reason)`.

### Display output

Bookings table and dashboard: `bookingId`, `memberName`, `courtName`, date/time, `duration`, `totalAmount`, composite status (failed payment overrides booking status). Drawer: same plus add-on chips (equipment names), `notes`. Schedule calendar: `memberName`, time range, `status`.

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `bookingId` | `id` | `Booking.id` |
| `memberId` | `userId` / `memberId` | `Booking.userId` |
| `memberName` | nested `user.fullName` | join |
| `courtId`, `courtName` | `courtId`, `court.name` | `Booking.courtId`, `Court.name` |
| `date`, times | `startTime`, `endTime` ISO | `Booking.startTime`, `endTime` |
| `duration` | `durationMinutes` | `Booking.durationMinutes` |
| `status`, `paymentStatus` | enums | `Booking.status`, `paymentStatus` |
| `totalAmount` | `totalAmount` | `Booking.totalAmount` |
| `addOns` | — | `BookingAddon` (not hydrated in context) |

---

## Payment (`Payment`)

**TypeScript:** `paymentId`, `bookingId`, `customerName`, `method`, `amount`, `status`, optional `paidDate`, `transactionReference`, `createdAt`.

**Enum:** `PaymentMethod` = Card | Cash | Bank Transfer | Online.

**Relations:** optional one-to-one `Booking`; member-facing name often derived from booking’s user in other apps—in Admin, `customerName` is often empty from hydration.

### Form inputs

| Field | Control | Required | Persisted |
| --- | --- | --- | --- |
| `status` | select (drawer) | yes | on change: `CONFIRMED` / `CANCELLED` / `FAILED` |

List filters (status, method, date range) are query-only.

### Display output

Stat cards: sums and counts by `status`. Table: `paymentId`, `bookingId`, `customerName`, `method`, `amount`, `status`, `paidDate`. Drawer: payment fields, booking reference (`courtName`, date, times), timeline from `createdAt` / `paidDate` / `status`.

### Hydration defaults

`customerName` = ''; `method` = Online; `transactionReference` from `providerRef` or `id`.

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `paymentId` | `id` | `Payment.id` |
| `bookingId` | `bookingId` | `Payment.bookingId` |
| `amount` | `amount` | `Payment.amount` |
| `status` | `status` | `Payment.status` |
| `paidDate` | `paidAt` | `Payment.paidAt` |
| `transactionReference` | `providerRef` | `Payment.providerRef` |
| `method` | `method` (when API provides) | `Payment.method` |

---

## Coach (`Coach`) and coach session (`CoachSession`)

**Coach type:** `coachId`, names, `email`, `phone`, `specialization`, `availability`, `status`, `bio`, `sessions[]`, `certifications[]`, `joinedAt`.

**CoachSession type:** `date`, `time`, `courtName`, `memberName`.

**Enums:** `CoachSpecialization` (five labels); `CoachStatus` = Active | Inactive | On Leave.

**Relations:** `CoachSession` → `Booking` → `Court`, `User`; `CoachAvailability` → optional `Court`.

### Form inputs

| Field | Control | Required | Persisted |
| --- | --- | --- | --- |
| `firstName`, `lastName` | text | yes | `fullName` |
| `email` | email | — | **disabled** |
| `phone` | text | — | **disabled** |
| `specialization` | select | no | `specialties[]` (single item) |
| `status`, `availability` | select / text | — | **disabled** |
| `bio` | textarea | no | yes |
| Certifications | text + add | — | **disabled** |

### Display output

Table: `coachId`, `fullName`, contact, `specialization`, `availability`, `status`. Drawer: bio, certification list, assigned sessions with `memberName`, `courtName`, date, time.

### Hydration defaults

`email` from API when present; `phone` = ''; `availability` = Available; `status` = Active; `sessions` / `certifications` = [].

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `coachId` | `id` | `Coach.id` |
| `fullName` | `fullName` | `Coach.fullName` |
| `specialization` | `specialties[0]` | `Coach.specialties` JSON |
| `bio` | `bio` | `Coach.bio` |
| Sessions (when loaded) | via `CoachSession` + booking joins | `CoachSession`, `Booking` |

---

## Equipment (`Equipment`)

**TypeScript:** `equipmentId`, `name`, `quantity`, `inUse`, `available`, `hourlyRate`, `condition`, `status`, optional `notes`, optional `image`, `lowStockThreshold`.

**Enums:** `EquipmentCondition` = Excellent | Good | Fair | Poor; `EquipmentStatus` = Active | Inactive.

**Relations:** `BookingAddon`, `InventoryReservation` → `Booking`.

### Form inputs

| Field | Control | Required | Persisted |
| --- | --- | --- | --- |
| `name` | text | yes | yes |
| Image | file | no | upload `EQUIPMENT_IMAGE` |
| `quantity` | number ≥1 | yes | `quantityTotal` |
| `hourlyRate` | number | create | create only → `hourlyRateMinor` |
| `lowStockThreshold` | number | no | yes |
| `status` | Active / Inactive | yes | yes |
| `condition` | in state | — | sent uppercase; **no modal control** |

### Display output

Stat cards: item count, `inUse`, `available`, low-stock count. Table: `name` (+ badge), `quantity`, `hourlyRate`, `status`. View modal: full inventory fields including `condition`, `notes`, `image`.

### Hydration defaults

`available` = total − reserved; `condition` = Good unless API maps otherwise; `image` from `imageFileId` URL.

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `equipmentId` | `id` | `Equipment.id` |
| `quantity` | `quantityTotal` | `Equipment.quantityTotal` |
| `inUse` | `quantityReserved` | `Equipment.quantityReserved` |
| `hourlyRate` | minor units / 100 | `Equipment.hourlyRateMinor` |
| `status` | `ACTIVE` / `INACTIVE` | `Equipment.status` |
| `condition` | uppercase string | `Equipment.condition` |
| `lowStockThreshold` | same | `Equipment.lowStockThreshold` |

---

## Offer (`Offer`)

**TypeScript:** `offerId`, `title`, optional `description`, `discountType`, `discountValue`, `activeFromDate`, `activeToDate`, `daysOfWeek[]`, `timeWindows[]`, `courtIds[]`, `status`, `priority`.

**Enums:** `OfferDiscountType` = Percentage | Flat; `OfferStatus` = Active | Inactive; `WeekdayKey` = Sun–Sat.

**Relations:** `OfferCourt` → `Court`; `OfferTimeWindow` child rows.

### Form inputs

| Field | Control | Required | Persisted |
| --- | --- | --- | --- |
| `title` | text | yes | yes |
| `status` | Active / Inactive | yes | yes |
| `discountType` | Percentage / Flat | yes | `PERCENTAGE` / `FLAT` |
| `discountValue` | number | yes | minor or bps per type |
| `activeFromDate`, `activeToDate` | date | yes | yes |
| `startTime`, `endTime` | 30-min selects | yes | `timeWindows[]` |
| `daysOfWeek` | multi Sun–Sat | ≥1 | yes |
| `courtIdsRaw`, `priority` | state | — | **not rendered**; `courtIds` often empty, `priority` defaulted on save |

### Display output

Stat cards: totals by type/status. Table: `offerId`, `title`, discount display, `status`, date range. Drawer: discount, `priority`, courts (“All Courts” or names from `courtIds`).

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `offerId` | `id` | `Offer.id` |
| `discountValue` (flat) | `discountValueMinor` | `Offer.discountValueMinor` |
| `discountValue` (%) | `discountPercentBps` | `Offer.discountPercentBps` |
| `daysOfWeek` | JSON array | `Offer.daysOfWeek` |
| `timeWindows` | nested | `OfferTimeWindow` |
| `courtIds` | `courtIds` / `courts[].courtId` | `OfferCourt` |

---

## Partner enquiry (`PartnerEnquiry`)

**TypeScript:** `enquiryId`, `name`, `company`, `email`, `phone`, `sponsorshipGoal`, `status`, `submittedAt`, optional `adminNotes`.

**Enum:** `EnquiryStatus` = New | Reviewed | Contacted | Rejected.

**Relations:** `Club`; `PartnerEnquiryUpdate` audit rows.

### Form inputs

| Field | Control | Required | Persisted |
| --- | --- | --- | --- |
| `status` | select (table + drawer) | yes | uppercase enum |
| `adminNotes` | textarea (drawer) | no | trimmed or null |

Contact fields in drawer are read-only.

### Display output

Stat cards by status. Table: `name`, `enquiryId`, `company`, contact, `sponsorshipGoal`, `submittedAt`, inline `status`. Drawer: contact block, goal, notes.

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `enquiryId` | `id` | `PartnerEnquiry.id` |
| `status` | `NEW` / … | `PartnerEnquiry.status` |
| `adminNotes` | same | `PartnerEnquiry.adminNotes` |
| `submittedAt` | `submittedAt` or `createdAt` | `PartnerEnquiry.submittedAt` |

---

## Notification (`Notification`)

**TypeScript:** `notificationId`, `title`, `message`, `category`, `isRead`, `createdAt`, optional `actionLabel`, `actionRoute`.

**Enum:** `NotificationCategory` = Booking | Payment | System | Member (hydration sets all to System today).

**Relations:** `User` recipient; optional `Club`.

### Form inputs

None (mark read / navigation actions only).

### Display output

Unread count in header; tabs by category; cards: `title`, `message`, `category`, relative `createdAt`, optional action link.

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `title` | `subject` | `Notification.subject` |
| `message` | `message` | `Notification.message` |
| `isRead` | `isRead` | `Notification.isRead` |
| `createdAt` | `createdAt` | `Notification.createdAt` |

---

## Club settings (`ClubSettings`)

**TypeScript:** `clubName`, `address`, `phone`, `email`, `website`, `websiteLanguage`, `currency`, `timezone`, `bookingLeadTime`, `cancellationHours`, `maxBookingsPerMember`, `autoConfirm`, `emailNotifications`, `smsNotifications`, `overdueReminders`.

**Context:** single object in `AppDataContext`; full-page form on Settings (no table).

### Form inputs

All fields on Settings page are editable except Save is disabled until dirty. Groups: club contact, booking rules, regional (`currency`, `timezone`), notification toggles. `websiteLanguage` options include `en`, `ar`, `fr`, `es`, `hi`. Currency includes BHD, SAR, AED, USD, GBP, EUR, INR.

### Display output

No dedicated read-only cards; form reflects hydrated `settings`.

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| `timezone` | `timezone` | `ClubSettings.timezone` |
| `currency` | `currencyCode` | `ClubSettings.currencyCode` |
| `bookingLeadTime` | `leadTimeMinutes` | `ClubSettings.leadTimeMinutes` |
| `cancellationHours` | `cancellationCutoffMinutes` (×60) | `ClubSettings.cancellationCutoffMinutes` |
| `maxBookingsPerMember` | `maxActiveBookingsPerMember` | `ClubSettings.maxActiveBookingsPerMember` |
| `autoConfirm` | `autoConfirmBookings` | `ClubSettings.autoConfirmBookings` |
| Club + notification fields | metadata keys on PUT | `ClubSettings.metadata` JSON |

---

## Schedule block (`SlotBlock`)

Not modeled in `src/types/index.ts`. Loaded on Schedule (and partially mirrored in Bookings for blocked-slot reads).

**Relations:** `Court`, optional `CourtSlotTemplate`, `Club`.

### Form inputs

| Field | Control | Required | Persisted |
| --- | --- | --- | --- |
| `blockCourtId` | court search | yes | `courtId` |
| `blockReason` | presets or text | no | `reason` |
| Per-slot Block/Unblock | actions | — | `createScheduleBlock` / `releaseScheduleBlock` |

Uses `selectedDate` as `blockDate`. Past dates hide block modal.

### Display output

Calendar: per-day booking counts; pills with `memberName`, time, `status`; blocked slots show time + reason. Sidebar lists bookings and blocks with `court.name`.

### API / DB mapping

| UI | API | DB |
| --- | --- | --- |
| Block | `POST /schedule/blocks` | `SlotBlock` |
| Release | `POST .../release` | `releasedAt` |
| `blockDate` | ISO date | `SlotBlock.blockDate` |

---

## Report aggregates (read-only)

`ReportsPage` and parts of `DashboardPage` compute views from report APIs and in-memory joins—not separate persisted Admin entities.

| Surface | Fields | Join logic |
| --- | --- | --- |
| Booking status pie | counts by CONFIRMED / COMPLETED / CANCELLED | report API |
| Payment pie | counts by payment `status` | `payments` in context |
| Utilization chart | `courtName`, `utilization` % | report bookings per `courtId` vs slot count |
| Top courts | `court.name`, revenue, booking count | payments ↔ report bookings by `bookingId`, `courtId` |
| Dashboard revenue | bucket `label`, sum `amount` | confirmed payments in range |
| Dashboard utilization | `courtName`, `utilization` | bookings per court in range |

---

## UI join index (display-time relations)

| From | Shown field | Resolved via |
| --- | --- | --- |
| Booking | `memberName` | `User.fullName` |
| Booking | `courtName` | `Court.name` |
| Payment | booking detail | `bookings` by `bookingId` |
| Member drawer | bookings, payments | `memberId`, then `payment.bookingId` |
| Offer drawer | court names | `courtIds` → `courts` |
| Coach drawer | sessions | `CoachSession` + booking member/court |
| Bookings drawer | add-on labels | `addOns` → equipment `name` (when populated) |
| Dashboard / schedule | court/member labels | `courtId`, `userId` on bookings |

---

## Fields present in UI but not authoritative on save

| Area | Field | Behavior |
| --- | --- | --- |
| Members | `status` | Disabled; not sent |
| Coaches | email, phone, status, availability, certifications | Disabled |
| Admin users | phone, role | Disabled |
| Account | phone, role | Disabled |
| Courts | slot price, block toggle, footer status enum | Disabled or omitted from API |
| Bookings | equipment add-ons on create/edit | Local UI only |
| Offers | court picker, priority in modal | Hidden or defaulted |
| Equipment | `condition` in form state | No control; default on write |
| Notifications | `category` tabs | Hydrated as System for all rows |
| Payments / bookings | `customerName`, `method` | Often defaulted empty/Online in context |

For canonical write mappings per form, see `apps/api/docs/admin-field-mapping-matrix.md`.
