# PostgreSQL Timezone and Money Policy

This policy standardizes temporal and monetary handling for correctness across both frontends and backend services.

## 1) Timezone Policy

## Canonical rules
- Persist all event timestamps as `timestamptz` in UTC.
- Store club business timezone in `club_settings.timezone` (IANA string).
- Keep local scheduling fields explicit:
  - `booking_date` (club-local date)
  - slot template `start_local_time`, `end_local_time`

## Why this model
- Admin schedule and member availability are local-day workflows.
- UTC-only date comparisons cause day-boundary bugs for booking lead/cancel windows.

## Usage policy
- API receives local booking intent (`date`, local time identifiers), resolves to UTC `start_at/end_at` using club timezone.
- API responses include both canonical UTC timestamps and local presentation fields where needed.
- All policy checks (lead time, cancellation cutoff) are computed against club-local clock.

## 2) Monetary Policy

## Canonical rules
- No floating point (`Float`, `DOUBLE PRECISION`) for financial values.
- Use minor units as `bigint`:
  - `price_minor`, `subtotal_minor`, `discount_minor`, `total_minor`, `amount_minor`
- Persist `currency_code` (`char(3)`) with each monetary row.

## Why this model
- Avoids rounding drift across quote/create/report paths.
- Supports exact reconciliation between booking totals, payment records, and exports.

## Display conversion
- UI formatting converts minor units to decimal view by currency exponent.
- Booking keeps immutable price snapshots (subtotal/discount/total) at confirmation.

## 3) Cross-Service Consistency Rules

- Quote endpoint and create endpoint must use the same pricing engine version.
- Payment amount must equal booking `total_minor` unless explicit admin adjustment flow exists.
- Refunds should reference original payment amount snapshots to avoid recomputation errors.

## 4) Migration Guidance

- Add minor-unit columns in additive migration.
- Backfill from legacy float columns with deterministic rounding strategy.
- Switch API reads/writes to minor-unit columns.
- Remove float columns only after full cutover verification.
