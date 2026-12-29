# Backend Business Rules Specification

This document defines backend-enforced rules inferred from both frontends.

Status legend:
- `CURRENT`: behavior already present in frontend logic.
- `TARGET`: backend rule that must be enforced for parity/reliability.

## 1) Booking Rules

1. Booking requires `member`, `court`, `date`, `start_time`, `duration`.
2. A slot is bookable only when:
   - slot template is active,
   - court is active,
   - slot is not blocked by day-level block,
   - slot does not overlap an existing active booking.
3. Overlap policy: for the same court, no intersecting ranges where booking status is active (`CONFIRMED` or `COMPLETED`).
4. Booking cancellation:
   - only permitted by owner/admin roles,
   - enforces cancellation cutoff policy from club settings (unless admin override),
   - updates booking status + linked payment status in same transaction.
5. Booking completion transition only from confirmed state.
6. Rescheduling follows create-like conflict checks and should preserve audit trail.

## 2) Pricing Rules

Current behavior:
- both frontends compute parts of totals in UI state.

Target behavior:
- backend is pricing authority; UI only displays quote response.

Total amount uses:

`total = court_component + addons_component - membership_discount`

- `court_component` (per court, `pricingMode` on `Court`):
  - **`DURATION_TIER`** (default): flat tier from `CourtRateBand` + `CourtRateTier` — band chosen by **booking start** local time (`startLocalTime`–`endLocalTime`, `00:00` = midnight close); price is the tier for `durationMinutes` (60/90/120 by default). Templates are availability-only (`priceMinor` not used for quotes).
  - **`HOURLY_LEGACY`**: template `priceMinor` as hourly rate × `durationMinutes / 60`, with `basePriceMinor` fallback.
  - Configure bands via `GET/PUT /courts/:id/pricing`; sync 30-minute grid via `PUT /courts/:id/schedule` (optional `priceMinor` on templates when tier mode).
- `addons_component`: sum of each add-on `(unit_rate * duration_hours * qty)`.
- `membership_discount`:
  - Standard: 0%
  - Premium: 10%
  - VIP: 15%
  - Guest: 0%

Rounding and currency:
- store monetary values in minor units or fixed decimal numeric;
- return formatted currency metadata to clients.

## 3) Payment Rules

Allowed payment transitions:
- `CONFIRMED -> REFUNDED` (admin only)
- `FAILED -> CONFIRMED` (after successful retry)
- `FAILED -> CANCELLED`
- `CONFIRMED -> CANCELLED` (if domain supports manual cancellation after confirmation)
- `CANCELLED` is terminal unless explicit admin reopen policy exists.

Effects:
- changing payment state updates derived booking `payment_status`;
- payment status changes are auditable and emit notification events;
- idempotent operation required for capture/cancel/refund endpoints.

Payment statuses (canonical, no pending):
- `CONFIRMED`
- `FAILED`
- `CANCELLED`
- `REFUNDED`

## 4) Inventory and Add-on Rules

1. Add-on reservation cannot exceed available stock.
2. Availability is computed from:
   - `quantity_total`,
   - `quantity_in_use`,
   - temporary booking holds (if payment pending hold is implemented).
3. Low-stock threshold breach triggers system notification event.
4. Inventory adjustments are audited and role-restricted.

## 5) Policy Rules (Club Settings)

Configurable at club level:
- advance booking lead time (hours/minutes)
- cancellation cutoff (hours)
- max active bookings per member
- optional auto-confirm behavior
- notifications toggles (email/sms/reminders)

Enforcement:
- rules evaluated server-side on create/update/cancel booking;
- frontend may pre-check, but backend is source of truth.

## 6) Access and Authorization Rules

Role model baseline:
- `CLUB_ADMIN`
- `MEMBER`
- `GUEST`

Examples:
- member can view/cancel only own bookings;
- finance can update payment statuses and exports;
- ops/admin can manage courts/slots/schedule blocks.

## 7) Reliability and Audit Rules

1. Mutating booking and payment endpoints must support idempotency keys.
2. All admin mutations write audit logs with `actor`, `action`, `before`, `after`, `timestamp`.
3. Domain events are written to outbox in same transaction as source mutation.
