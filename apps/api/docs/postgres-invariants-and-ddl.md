# PostgreSQL Invariants and DDL Blueprint

This file defines the hard database rules required to keep booking, payments, and inventory consistent under concurrency.

## 1) Required Extensions

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
```

## 2) Enum Contracts

```sql
CREATE TYPE role_type AS ENUM ('CLUB_ADMIN', 'MEMBER', 'GUEST');
CREATE TYPE booking_status AS ENUM ('CONFIRMED', 'CANCELLED', 'COMPLETED');
CREATE TYPE payment_status AS ENUM ('CONFIRMED', 'FAILED', 'CANCELLED', 'REFUNDED');
```

## 3) Booking Integrity

```sql
ALTER TABLE bookings
  ADD CONSTRAINT bookings_time_order_chk CHECK (end_at > start_at),
  ADD CONSTRAINT bookings_duration_chk CHECK (duration_minutes > 0);
```

### Overlap prevention for active bookings

```sql
ALTER TABLE bookings
  ADD CONSTRAINT bookings_no_overlap_excl
  EXCLUDE USING gist (
    club_id WITH =,
    court_id WITH =,
    tstzrange(start_at, end_at, '[)') WITH &&
  )
  WHERE (status IN ('CONFIRMED', 'COMPLETED'));
```

## 4) Slot Template and Block Uniqueness

```sql
ALTER TABLE court_slot_templates
  ADD CONSTRAINT slot_template_unique_per_window
  UNIQUE (club_id, court_id, day_of_week, start_local_time, end_local_time);

CREATE UNIQUE INDEX slot_blocks_unique_active_idx
ON slot_blocks(slot_template_id, block_date)
WHERE released_at IS NULL;
```

## 5) Inventory Safety

```sql
ALTER TABLE equipment
  ADD CONSTRAINT equipment_quantity_nonnegative_chk CHECK (quantity_total >= 0),
  ADD CONSTRAINT equipment_reserved_nonnegative_chk CHECK (quantity_reserved >= 0),
  ADD CONSTRAINT equipment_reserved_lte_total_chk CHECK (quantity_reserved <= quantity_total);
```

## 6) Payment and Booking Consistency

```sql
ALTER TABLE payments
  ADD CONSTRAINT payments_booking_unique UNIQUE (booking_id);
```

Recommended trigger behavior:
- when `payments.status` changes, sync `bookings.payment_status` in same transaction
- prevent invalid state pairs (for example, booking `CANCELLED` with payment `CONFIRMED` unless explicit override path exists)

## 7) Idempotency Safety

```sql
ALTER TABLE idempotency_keys
  ADD CONSTRAINT idempotency_scope_unique
  UNIQUE (club_id, operation, idempotency_key);
```

## 8) Audit/Outbox Append-Only Guidance

- `audit_logs` and `outbox_events` should be append-only in application logic.
- No updates/deletes except controlled retention jobs.
