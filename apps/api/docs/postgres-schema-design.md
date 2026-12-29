# PostgreSQL Schema Design (Production Target)

This is the production target schema for the booking platform, derived from both frontends and current API behavior.

## Design Principles

- Backend is the single source of truth for availability, quote, booking, payment, and inventory.
- Hard invariants are enforced in PostgreSQL, not only in app code.
- Event timestamps are persisted in UTC (`timestamptz`); scheduling semantics remain club-local.
- Monetary values use exact types (minor units), never floating point.
- Migration path is additive first, hardening second.

## Canonical Domains and Tables

### Identity and auth
- `users`
- `user_credentials`
- `user_sessions`

### Club and policy
- `clubs`
- `club_settings`
- `club_settings_history`

### Operations
- `members`
- `coaches`
- `coach_sessions`
- `notifications`
- `partner_enquiries`

### Courts and schedule
- `courts`
- `court_slot_templates`
- `slot_blocks`

### Bookings and commerce
- `bookings`
- `booking_addons`
- `equipment`
- `inventory_reservations`
- `payments`
- `booking_status_events`
- `payment_status_events`

### Reliability and traceability
- `idempotency_keys`
- `outbox_events`
- `audit_logs`

## Relationship Snapshot

```mermaid
erDiagram
  clubs ||--o{ users : has
  clubs ||--o{ members : has
  clubs ||--o{ courts : has
  clubs ||--|| club_settings : config
  club_settings ||--o{ club_settings_history : versions
  courts ||--o{ court_slot_templates : defines
  court_slot_templates ||--o{ slot_blocks : blockedOnDate
  members ||--o{ bookings : owns
  courts ||--o{ bookings : hosts
  bookings ||--o{ booking_addons : includes
  equipment ||--o{ booking_addons : referencedBy
  bookings ||--|| payments : settles
  bookings ||--o{ booking_status_events : events
  payments ||--o{ payment_status_events : events
  users ||--o{ audit_logs : actor
```

## Canonical Enums

- `role_type`: `CLUB_ADMIN`, `MEMBER`, `GUEST`
- `booking_status`: `CONFIRMED`, `CANCELLED`, `COMPLETED`
- `payment_status`: `CONFIRMED`, `FAILED`, `CANCELLED`, `REFUNDED`

## Core Table Shape (High-Level)

### `bookings`
- `id uuid pk`
- `club_id uuid fk`
- `member_id uuid fk`
- `court_id uuid fk`
- `slot_template_id uuid fk null`
- `booking_date date not null`
- `start_at timestamptz not null`
- `end_at timestamptz not null`
- `duration_minutes smallint not null`
- `status booking_status not null`
- `payment_status payment_status not null`
- `subtotal_minor bigint not null`
- `discount_minor bigint not null`
- `total_minor bigint not null`
- `currency_code char(3) not null`
- `pricing_version int not null`
- `notes text null`
- `created_by uuid fk null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- `cancelled_at timestamptz null`
- `completed_at timestamptz null`

### `court_slot_templates`
- `id uuid pk`
- `club_id uuid fk`
- `court_id uuid fk`
- `day_of_week smallint not null`
- `start_local_time time not null`
- `end_local_time time not null`
- `price_minor bigint not null`
- `currency_code char(3) not null`
- `is_active boolean not null`
- `is_blocked_default boolean not null`
- `block_reason_default text null`

### `slot_blocks`
- `id uuid pk`
- `club_id uuid fk`
- `court_id uuid fk`
- `slot_template_id uuid fk`
- `block_date date not null`
- `reason text null`
- `created_by uuid fk`
- `created_at timestamptz not null default now()`
- `released_at timestamptz null`

### `equipment`
- `id uuid pk`
- `club_id uuid fk`
- `name text not null`
- `quantity_total int not null`
- `quantity_reserved int not null`
- `hourly_rate_minor bigint not null`
- `currency_code char(3) not null`
- `condition equipment_condition not null`
- `status equipment_status not null`
- `low_stock_threshold int not null`
- `updated_at timestamptz not null default now()`

### `payments`
- `id uuid pk`
- `club_id uuid fk`
- `booking_id uuid fk unique`
- `amount_minor bigint not null`
- `currency_code char(3) not null`
- `method payment_method not null`
- `status payment_status not null`
- `provider text null`
- `provider_ref text null`
- `paid_at timestamptz null`
- `created_at timestamptz not null default now()`

## Timezone Handling

- Persist event times as UTC `timestamptz`.
- Keep business-day semantics explicit:
  - `booking_date` = club-local date for policy checks and schedule views.
  - slot templates store local wall-clock times.
- Resolve local-day boundaries using `club_settings.timezone` (IANA).

## Monetary Strategy

- Use minor-unit integers (`*_minor bigint`) for all money.
- Persist `currency_code` on rows with financial values.
- Keep booking price snapshots immutable after confirmation.

## DB Invariants (Hard Constraints)

- `end_at > start_at`
- `duration_minutes > 0`
- no negative stock values
- reserved stock must not exceed total stock
- unique slot templates per court/day/time window
- unique active slot block per slot/date
- unique idempotency key per `(club_id, operation, idempotency_key)`

### Overlap prevention (active bookings)

Use exclusion constraint:

```sql
EXCLUDE USING gist (
  club_id WITH =,
  court_id WITH =,
  tstzrange(start_at, end_at, '[)') WITH &&
)
WHERE (status IN ('CONFIRMED', 'COMPLETED'));
```

## Indexing Baseline

- `bookings(club_id, court_id, booking_date, start_at)`
- `bookings(club_id, member_id, created_at desc)`
- `bookings(club_id, status, booking_date)`
- partial index on active booking rows
- `slot_blocks(club_id, block_date, court_id)`
- `payments(club_id, status, created_at desc)`
- `notifications(club_id, is_read, created_at desc)`
- `audit_logs(club_id, created_at desc)`
- `idempotency_keys(club_id, operation, idempotency_key)` unique

## Scalability Strategy

- Keep OLTP writes normalized and transactional.
- Move heavy dashboard/report reads to projection tables/materialized aggregates:
  - `daily_booking_metrics`
  - `daily_revenue_metrics`
  - `inventory_low_stock_snapshot`
- Partition high-volume append tables (`bookings`, `payments`, `audit_logs`, `outbox_events`) monthly when required by growth.

## Current vs Target Deltas

- Current Prisma role/status enums differ from canonical target.
- Current schema uses `Float` for money in multiple entities.
- Date-specific slot blocks and inventory reservation semantics need full persistence.
- DB-level overlap exclusion is required to eliminate race-condition double booking.
