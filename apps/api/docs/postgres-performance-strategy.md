# PostgreSQL Performance Strategy

This strategy separates transactional integrity paths from high-volume read paths and scales safely as data grows.

## 1) Transactional Write Path (OLTP)

- Keep writes normalized in source tables (`bookings`, `payments`, `inventory_reservations`, `slot_blocks`).
- Use short transactions and row-level locks only on contention points:
  - overlap exclusion on bookings
  - inventory counters for equipment
  - idempotency key insert/check
- Enforce all critical constraints in DB so retries are safe.

## 2) Operational Query Indexing

## Bookings
```sql
CREATE INDEX bookings_club_court_date_start_idx
ON bookings (club_id, court_id, booking_date, start_at);

CREATE INDEX bookings_club_member_created_desc_idx
ON bookings (club_id, member_id, created_at DESC);

CREATE INDEX bookings_club_status_date_idx
ON bookings (club_id, status, booking_date);

CREATE INDEX bookings_active_partial_idx
ON bookings (club_id, court_id, start_at)
WHERE status IN ('CONFIRMED', 'COMPLETED');
```

## Blocks and schedule
```sql
CREATE INDEX slot_blocks_club_date_court_idx
ON slot_blocks (club_id, block_date, court_id)
WHERE released_at IS NULL;
```

## Payments
```sql
CREATE INDEX payments_club_status_created_desc_idx
ON payments (club_id, status, created_at DESC);
```

## Notifications
```sql
CREATE INDEX notifications_club_read_created_desc_idx
ON notifications (club_id, is_read, created_at DESC);
```

## Logs and reliability
```sql
CREATE INDEX audit_logs_club_created_desc_idx
ON audit_logs (club_id, created_at DESC);

CREATE INDEX outbox_events_pending_idx
ON outbox_events (status, created_at)
WHERE status = 'PENDING';
```

## 3) Reporting Read Models

Use derived tables/materialized views for heavy dashboard/report queries:
- `daily_booking_metrics`
- `daily_revenue_metrics`
- `court_utilization_daily`
- `inventory_low_stock_snapshot`

Update strategy:
- near-real-time via outbox/event consumers for operational dashboards
- scheduled refresh for heavyweight historical analytics

## 4) Partitioning Triggers

Partition only when table growth and retention justify it.

Recommended partition candidates:
- `bookings` by `booking_date` monthly
- `payments` by `created_at` monthly
- `audit_logs` by `created_at` monthly
- `outbox_events` by `created_at` monthly

Operational rule:
- create next partitions ahead of month rollover
- archive/drop old partitions by retention policy

## 5) Query Health and Maintenance

- Enable `pg_stat_statements` in production.
- Track p95/p99 latency for booking availability, booking list, payments list, reports.
- Tune autovacuum aggressively for hot tables (`bookings`, `payments`, `outbox_events`).
- Use `REINDEX CONCURRENTLY`/`VACUUM` maintenance windows for large btree growth.
