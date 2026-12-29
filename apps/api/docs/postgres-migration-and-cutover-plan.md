# PostgreSQL Migration and Cutover Plan

This plan moves from the current Prisma baseline to the production schema with minimal risk.

## Stage 0: Preflight

- Snapshot production schema and row counts.
- Audit invalid legacy values:
  - overlapping bookings
  - payment statuses outside target enum
  - role values outside target enum
  - money columns with unexpected precision
- Define rollback checkpoints for each stage.

## Stage 1: Additive Schema Expansion

- Add new tables:
  - `booking_status_events`, `payment_status_events`
  - `inventory_reservations`, `club_settings_history`
  - optional projection tables
- Add new columns (no behavior switch yet):
  - `*_minor` money fields
  - `booking_date`, `start_at`, `end_at` normalization columns (if needed)
  - `currency_code`, `pricing_version`
- Add non-breaking indexes.

## Stage 2: Backfill

- Backfill money minor-unit columns from legacy numeric/float fields.
- Backfill timezone-normalized booking rows:
  - compute UTC instants from local date/time + club timezone
- Backfill canonical enum mappings:
  - role `ADMIN` -> `CLUB_ADMIN`
  - remove obsolete payment statuses
- Populate status event history from current state when historical source is incomplete.

Validation queries:
- compare old/new totals by booking and payment
- detect overlap candidates before exclusion enablement
- detect inventory rows violating bounds

## Stage 3: Dual-Write Compatibility

- API writes old and new columns in same transaction.
- Reads continue from legacy columns while parity is measured.
- Add reconciliation jobs to verify:
  - booking totals old vs minor-unit
  - payment status sync
  - schedule/availability parity

## Stage 4: Constraint Hardening

- Resolve data violations found in reconciliation.
- Add strict checks and unique constraints.
- Enable booking overlap exclusion constraint last (after cleanup).
- Enable idempotency uniqueness and stock hard constraints.

## Stage 5: Read Switch

- Flip API read path to canonical columns and tables.
- Move dashboard/report endpoints to projection tables/materialized views.
- Monitor latency, error rates, and parity dashboards.

## Stage 6: Cleanup

- Remove deprecated columns/enums after stable soak window.
- Remove compatibility code from API.
- Finalize Prisma schema to canonical model.

## Backfill Safety Controls

- Batch updates with bounded transactions.
- Use deterministic ordering (`id` or time windows).
- Pause/resume markers for long-running jobs.
- Idempotent scripts with checkpoint tables.

## Cutover Checklist (API + both frontends)

- Contract alignment:
  - availability query param shape (`date` or accepted alias)
  - booking create payload contract
- Enum alignment:
  - roles: `CLUB_ADMIN`, `MEMBER`, `GUEST`
  - payment statuses without `PENDING`
- Pricing parity:
  - quote and booking totals match for identical inputs
- Concurrency test:
  - no double-bookings under parallel creates
- Inventory test:
  - cannot reserve beyond available stock
- Rollback tested for each stage boundary
