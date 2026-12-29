# Frontend Contract Spec

## Scope

This document freezes field-level contracts derived from:

- `apps/Admin Panel/src`
- `apps/padel-pro-management-os/src`

It classifies frontend data as:

- **Persisted**: must exist in backend/domain storage
- **Derived**: computed server-side or client-side from persisted data
- **UX-only**: presentation helper, not persisted

## Canonical Entities

### Booking

- **Persisted**
  - `bookingId`
  - `clubId`
  - `courtId`
  - `userId/memberId`
  - `date`
  - `startTime`
  - `endTime`
  - `durationMinutes`
  - `status`
  - `paymentStatus`
  - `notes`
  - `currencyCode`
  - `subtotalMinor`
  - `discountMinor`
  - `totalMinor`
  - `createdAt`
  - `cancelledAt`
  - `completedAt`
- **Derived**
  - `memberName`
  - `courtName`
  - `duration` (hours)
  - `effectiveStatus` (`Failed` visual when payment failed)
- **UX-only**
  - expanded drawer sections, local tab selection

### Payment

- **Persisted**
  - `paymentId`
  - `bookingId`
  - `amountMinor`
  - `currencyCode`
  - `status`
  - `provider`
  - `providerRef`
  - `method`
  - `paidAt`
  - `transactionMeta`
- **Derived**
  - display amount (`BHD` formatted)
  - payment timeline labels

### Offer

- **Persisted**
  - `offerId`
  - `clubId`
  - `title`
  - `description`
  - `discountType` (`PERCENTAGE|FLAT`)
  - `discountValueMinor` (flat) or `discountPercentBps`
  - `activeFromDate`
  - `activeToDate`
  - `daysOfWeek`
  - `timeWindows`
  - `courtIds`
  - `status`
  - `priority`
- **Derived**
  - applied offer label in booking summary

### Admin Management

- **Persisted**
  - admin user identity (`userId`, `fullName`, `email`, `phone`)
  - admin status (`ACTIVE|INACTIVE`)
  - role
  - permission set (page visibility)
  - created/last-login timestamps
- **Derived**
  - visible page count

### Equipment + Assets

- **Persisted**
  - equipment identity and stock fields (`id`, optional `clubId`, optional catalog `code`, `name`, `quantityTotal`, `quantityReserved`, `hourlyRateMinor`, `currencyCode`, `status`, `condition`, `lowStockThreshold`, `notes`)
  - optional image attachment metadata (`imageFileId` via `EQUIPMENT_IMAGE` upload)
  - reservation quantities and lifecycle (`InventoryReservation`, `BookingAddon` snapshots)
- **Derived**
  - `available` / `quantityAvailable` (`quantityTotal - quantityReserved`)
  - low-stock badge (`available <= lowStockThreshold`)
- **Member catalog**
  - `GET /api/equipment/bookable` returns active equipment for booking add-ons (auth required)

### Booking quote add-ons

`POST /api/bookings/quote` add-on lines use **flat per-unit pricing**: `lineTotalMinor = quantity × hourlyRateMinor` (not scaled by `durationMinutes`).

- **Response fields:** `subtotalMinor`, `addonMinor`, `discountMinor`, `totalMinor`, `totalAmount`, `currencyCode`, `addonLines[]`
- **`addonLines[]` item:** `equipmentId`, `name`, `quantity`, `unitRateMinor`, `lineTotalMinor`, `availableQuantity`
- **Stock:** returns `409` with `addonIssues[]` when requested quantity exceeds `availableQuantity` or equipment is inactive/missing

### Notifications

- **Persisted**
  - `notificationId`
  - `userId`
  - `title/subject`
  - `message`
  - `category/channel`
  - `isRead`
  - `createdAt/sentAt`
  - optional `actionLabel/actionRoute`
- **Derived**
  - unread counters

### Partner Enquiry

- **Persisted**
  - `enquiryId`
  - submitter fields (`name/company/email/phone`)
  - `sponsorshipGoal`
  - workflow status
  - `adminNotes`
  - timestamps

### Settings

- **Persisted**
  - club profile fields
  - booking policy knobs
  - notification toggles
  - locale/timezone/currency

## Required API Contract Additions

- `POST /api/bookings/quote`
- `PATCH /api/bookings/:id`
- `POST /api/bookings/:id/complete`
- `GET /api/bookings/:id`
- `GET /api/notifications`
- `PATCH /api/notifications/:id/read`
- `PATCH /api/notifications/read-all`
- `GET /api/settings`
- `PUT /api/settings`
- `GET/POST/PUT/DELETE /api/offers`
- `GET/POST/PUT/DELETE /api/admin-management/admins`
- `GET/POST/PATCH /api/partner-enquiries`
- `POST /api/files/upload`
- `GET /api/files/:id`
- `GET /api/bookings/window-options`
- `GET /api/bookings/day-fill`

### Member booking window options

`GET /api/bookings/window-options` is a stepped read model for the member booking picker.

- `date` (`YYYY-MM-DD`, required): returns `{ date, timezone, startTimes: [{ localTime, label, startTimeIso, courtsAvailableCount }] }`.
- `date` + `startTime` (`HH:mm`, on the hour): returns `{ durations: [{ minutes, courtsAvailableCount }], maxDurationMinutes }` for 60–180 minute steps in 30-minute increments.
- `date` + `startTime` + `durationMinutes`: returns `{ courts: [{ id, name, surface, isIndoor, imageFileIds, indicativePriceMinor, currencyCode }] }`.

`startTimeIso` from the picker must be reused for `POST /api/bookings/quote` and `POST /api/bookings`.

### Member booking day fill

`GET /api/bookings/day-fill?from=YYYY-MM-DD&days=10` returns `{ from, days, metrics: [{ date, totalSlots, bookedSlots, fillPercent }] }`.

`fillPercent` is `bookedSlots / totalSlots * 100` across active courts for each day, counting active `CourtSlotTemplate` segments as slots and `CONFIRMED`/`COMPLETED` booking overlap as booked.

## Status Transition Rules

- Booking:
  - `CONFIRMED -> COMPLETED|CANCELLED`
  - `COMPLETED` cannot be cancelled
- Payment:
  - `CONFIRMED -> REFUNDED`
  - `FAILED -> CONFIRMED` allowed only on successful retry
  - `CANCELLED` terminal unless admin override with audit reason

## Security Requirements Bound To Contract

- All mutation endpoints require auth + club scoping.
- Cookie-authenticated mutations require CSRF or same-origin verification.
- Idempotency key required for booking/payment create-like operations.
- All admin mutations must emit audit + outbox event.
