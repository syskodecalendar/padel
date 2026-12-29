# Booking Flow Architecture (User + Admin)

This document defines how booking should work across both frontends and the backend architecture needed to make it seamless and consistent.

Primary frontend references:
- Member booking flow: `apps/padel-pro-management-os/src/booking/context/BookingContext.tsx`
- Member booking container/modals: `apps/padel-pro-management-os/src/components/booking-flow/BookingContainer.tsx`
- Member API contract calls: `apps/padel-pro-management-os/src/api/client.js`
- Admin booking operations: `apps/Admin Panel/src/pages/bookings/BookingsPage.tsx`
- Admin schedule controls: `apps/Admin Panel/src/pages/schedule/SchedulePage.tsx`
- Admin domain types: `apps/Admin Panel/src/types/index.ts`
- Member booking types: `apps/padel-pro-management-os/src/booking/types.ts`

## 1) Current Booking Flow: Member Side

## UX sequence
1. Select date.
2. Select time slot.
3. Select duration.
4. Select court.
5. Select add-ons.
6. Confirm booking (auth gate at final step).
7. Payment confirmation modal.
8. Booking success modal with reference.

## State transitions (from `BookingContext`)
- `selectDate`: resets `time`, `duration`, `court`; fetches availability.
- `selectTime`: resets `duration`, `court`.
- `selectDuration`: sets duration option.
- `selectCourt`: sets selected court.
- `updateAddonQty`: bounded at minimum `0`.
- `totalPrice`: recomputed from selected slot, duration multiplier, court adjustment, and add-ons.
- `confirmBooking`: requires `date + time + duration + court`, then posts to `/bookings`.

## Current API expectations
- `GET /courts`
- `GET /bookings/availability?dateId=...` (current frontend query shape)
- `POST /bookings`
- `GET /bookings`

## Current gaps
- Client computes price before submit; backend must become final authority.
- Availability query key mismatch exists today (`dateId` vs backend `date` expectation).
- Login flow currently has local shortcut path in member app UI; must always use backend auth for protected write operations.

## 2) Current Booking Flow: Admin Side

## Booking management flow
1. Filter/search booking list.
2. Create/edit booking in modal with member/court/date/slot/add-ons.
3. Validate member/court required, slot validity, overlap, and block conditions.
4. Compute price breakdown (slot/base + add-ons - membership discount).
5. Save booking with selected booking and payment status.
6. Cancel booking via confirm dialog.
7. View booking details in drawer.

## Schedule management flow
1. Calendar view by month/day.
2. Filter by court and status.
3. Block/unblock slots for a selected date with reason.
4. Date-level blocks currently stored in browser session storage.

## Admin business logic already encoded in UI
- Active member and active court required for booking creation.
- Slot must be active, not blocked, not date-held, and not overlapping existing bookings.
- Membership discount mapping:
  - Standard `0%`
  - Premium `10%`
  - VIP `15%`
  - Guest `0%`
- Payment status in admin UI: `Confirmed`, `Failed`, `Cancelled` (no pending in target model).
- Booking cancel also cascades to linked payment cancel behavior in local admin state.

## 3) Unified Backend Domain Rules (Source of Truth)

## Role model
- `CLUB_ADMIN`
- `MEMBER`
- `GUEST`

## Canonical status sets
- Booking: `CONFIRMED`, `CANCELLED`, `COMPLETED`
- Payment: `CONFIRMED`, `FAILED`, `CANCELLED`, `REFUNDED`

## Availability rule pipeline (server-side)
1. Court is active.
2. Slot template exists and is active.
3. Date-level block does not exist for selected slot/date.
4. No overlap with existing active bookings for same court/time range.
5. Add-on inventory can satisfy requested quantities.

## Pricing authority
- Backend computes final quote and final booking total (`POST /bookings/quote`, create path re-quotes).
- Court fee (`DURATION_TIER`, default):
  - Per-court **rate bands** (`CourtRateBand`: local `startLocalTime` / `endLocalTime`, label).
  - **Duration tiers** (`CourtRateTier`: `durationMinutes` → flat `priceMinor` in fils).
  - Resolver: `resolveCourtPriceMinor({ courtId, startTime, durationMinutes })` — band from start time; booking must end before band close.
  - Allowed durations: `Court.allowedDurationMinutes` (default `[60, 90, 120]`); `GET /bookings/window-options` exposes only configured steps.
  - `CourtSlotTemplate.priceMinor` is **not** used for quotes in tier mode (availability grid only, typically 10:00–00:00).
- Legacy `HOURLY_LEGACY`: hourly template rate × duration.
- Add-ons: rate × duration hours × qty; minus offer/membership discount per policy.
- Admin: `PUT /courts/:id/pricing` then schedule sync; member/admin UIs display quote totals only.
- Existing confirmed bookings keep stored price snapshot.

## Booking write invariants
- Booking create/update/cancel are transactional.
- Final create path revalidates availability + quote before commit.
- Cancellation updates booking and payment state consistently.
- Mutating endpoints support idempotency keys.

## 4) Target Booking-Centric Architecture

## Modules
- `identity-access`: auth, sessions, role checks
- `courts-slots`: courts, slot templates, date-level blocks
- `inventory-pricing`: equipment/add-ons, rates, stock checks
- `bookings`: availability, quote, create/update/cancel/history
- `payments`: payment status lifecycle and booking linkage
- `audit`: admin mutation logs
- `notifications-reports`: derived events and aggregates

## Data flow
```mermaid
flowchart TD
    memberUi[MemberUI] --> availabilityApi[AvailabilityAPI]
    memberUi --> quoteApi[QuoteAPI]
    memberUi --> bookingApi[BookingWriteAPI]
    adminUi[AdminUI] --> bookingApi
    adminUi --> scheduleApi[SlotBlockAPI]
    adminUi --> pricingApi[PricingInventoryAPI]
    availabilityApi --> bookingDomain[BookingDomainService]
    quoteApi --> bookingDomain
    bookingApi --> bookingDomain
    scheduleApi --> bookingDomain
    pricingApi --> bookingDomain
    bookingDomain --> policyEngine[PolicyEngine]
    bookingDomain --> inventoryEngine[InventoryEngine]
    bookingDomain --> pg[(PostgreSQL)]
    bookingDomain --> outbox[OutboxEvents]
```

## Core storage direction
- `bookings` with time range fields and overlap protection
- `court_slot_templates` and `slot_blocks` (date-specific)
- `booking_addons` and `equipment` stock columns
- `payments` linked by booking id
- `audit_logs`, `idempotency_keys`, `outbox_events`

## 5) API Contract Direction (Booking Domain)

## Read APIs
- `GET /bookings/availability?date=YYYY-MM-DD&courtId=&duration=`
- `POST /bookings/quote`
- `GET /bookings` (role-scoped: member own history, admin filtered)
- `GET /bookings/:id`

## Write APIs
- `POST /bookings` (idempotent, transactional)
- `PATCH /bookings/:id` (role + ownership aware)
- `POST /bookings/:id/cancel`
- `POST /bookings/:id/complete`

## Schedule/admin APIs
- `POST /schedule/slot-blocks`
- `DELETE /schedule/slot-blocks/:id`
- `GET /schedule/slot-blocks?date=&courtId=`

## Compatibility rollout notes
- Normalize member availability query from `dateId` to `date`.
- Move member flow from client-total to `quote -> confirm`.
- Preserve response compatibility until both frontends are migrated.

## 6) Implementation Phases

## Phase 1: Contract stabilization
- Fix availability query contract mismatch.
- Introduce quote endpoint.
- Align booking create payload to backend validated fields.

## Phase 2: Shared booking domain
- Centralize overlap/block/policy checks in backend service.
- Use same booking APIs for user and admin writes.

## Phase 3: Pricing and inventory authority
- Server-side final pricing only.
- Stock reserve/release on booking state transitions.

## Phase 4: Schedule persistence
- Replace admin sessionStorage blocks with persisted `slot_blocks`.
- Feed both admin and member availability from same source.

## Phase 5: Reliability/security hardening
- Idempotency for booking/payment writes.
- Audit trail for all admin booking and schedule mutations.
- Ownership + role checks for `CLUB_ADMIN`, `MEMBER`, `GUEST`.

## 7) Acceptance Criteria

- Member and admin see identical availability for same date/court.
- Admin slot blocks/pricing/inventory changes are reflected in member flow on next fetch.
- No double-booking under concurrent requests.
- Inventory cannot be oversubscribed under concurrent create flows.
- Booking and payment statuses remain synchronized with no `PENDING`.
