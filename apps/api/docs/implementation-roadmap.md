# Backend Implementation Roadmap

This roadmap is aligned to the currently implemented frontend behavior in:
- `apps/padel-pro-management-os` (member-facing app)
- `apps/Admin Panel` (operations/admin app)

It expands feature scope, backend business logic, and authentication/security implementation requirements.

Detailed booking architecture reference:
- `apps/api/docs/booking-flow-architecture.md`

## Current Integration Baseline (Important)

- `apps/Admin Panel`: mostly local/mock state (`AppDataContext`) and not yet backend-integrated.
- `apps/padel-pro-management-os`: partially backend-integrated through `BookingContext` and `api/client`.
- Known contract mismatch to resolve first:
  - member app currently calls `/bookings/availability?dateId=...`,
  - backend route currently expects `date` query key.

## 1) Frontend Feature Scope (Enhanced)

## Member app (`apps/padel-pro-management-os`)
- Auth: register, login, logout, session continuity, profile dropdown.
- Booking journey: date -> slot -> duration -> court -> add-ons -> payment confirmation -> success state.
- Availability-driven booking UX with step gating.
- Booking history (upcoming/past) and cancellation actions.
- Member settings/profile and password update UX.
- Public site pages (about/contact/sponsorship) and partner interest capture potential.

## Admin app (`apps/Admin Panel`)
- Auth + protected route shell.
- Dashboard with KPI aggregates, trends, alerts, and operational shortcuts.
- Bookings module: advanced filters, create/edit, cancel, drawer detail.
- Schedule module: day-level planning, date-specific slot blocks with reason.
- Courts module: CRUD + slot template management + pricing controls.
- Members and coaches modules with relation/availability/session views.
- Payments module with status lifecycle and invoice/history views.
- Equipment/add-ons inventory management and low-stock visibility.
- Notifications inbox with read-state operations.
- Reports module with chart aggregates + export actions.
- Settings and account management.
- Partner enquiries status/notes workflow.

## 2) Backend Business Logic to Implement (Enhanced)

## Booking and availability logic
- Enforce active court + active slot + non-blocked day slot + no overlap.
- Apply booking policies from club settings:
  - lead time,
  - cancellation cutoff,
  - max active bookings per member,
  - auto-confirm behavior (if enabled).
- Atomic booking create/update/cancel transaction boundary.
- Reschedule treated as conflict-checked mutation with full audit trail.

## Pricing and add-on logic
- Total amount formula:
  - slot/base price (duration aware),
  - plus add-on hourly/quantity cost,
  - minus membership-tier discount.
- Price quote endpoint and server-side recalculation before final save.
- Currency consistency via club settings and numeric precision rules.
- Frontend parity rule:
  - Admin edits to court slot price, court base price, equipment rates, or membership discounts must immediately affect new user-side quotes.
  - Existing confirmed bookings keep a price snapshot (do not retroactively change totals).

## Payment logic
- No `PENDING` status in domain model.
- Defined status transition graph (`CONFIRMED/PAID`, `FAILED`, `CANCELLED`, `REFUNDED`).
- Booking creation must select an initial payment status from the supported set and persist it consistently across admin and member views.
- Booking `payment_status` synchronized with payment mutations.
- Webhook-safe and manual admin-safe transition handling.
- Idempotent capture/cancel/refund flows.

## Inventory logic
- Prevent over-allocation of add-ons/equipment.
- Track `total`, `in_use`, `available`; enforce non-negative invariants.
- Trigger low-stock notification events and dashboard counts.
- Reservation consistency rule:
  - Add-on inventory is reserved at booking confirmation and released on cancellation/refund paths that invalidate usage.
  - Admin-side inventory edits cannot reduce stock below already reserved quantity.

## Cross-frontend court/slot/pricing/inventory consistency model
- Admin Panel is source of truth for:
  - court activation/deactivation,
  - slot templates and date-level slot blocks,
  - slot/base pricing,
  - equipment catalog, rates, and stock,
  - booking policy settings.
- Member app consumes only backend-calculated availability and pricing snapshots; it must never compute final authority values independently.
- Availability resolution order (server-side):
  1. Court active check
  2. Slot template active check
  3. Date-level slot block check
  4. Overlap check against existing active bookings
  5. Inventory availability for chosen add-ons
- Required synchronization guarantees:
  - If admin blocks a slot, member-side availability must hide/disable it immediately on next fetch.
  - If admin changes pricing, member quote endpoint returns new values for new checkouts.
  - If admin updates inventory, member add-on quantity limits update on next quote/availability call.
- Recommended API shape for seamless UX:
  - `/availability` returns bookable slots with reason codes for non-bookable slots.
  - `/bookings/quote` returns server-authoritative pricing breakdown and inventory checks.
  - `/bookings` create endpoint revalidates availability + quote before commit.

## Notification and reporting logic
- Notification events generated from booking/payment/inventory/system changes.
- Read-state operations are user-scoped and auditable.
- Dashboard/report aggregations support date range and module filters.
- Export jobs for reports and payments with downloadable artifacts.

## 3) Authentication and Security Implementation Plan

## Auth model
- Short-lived access token + rotating refresh token.
- Refresh token stored as hashed value in DB session table.
- Cookie-based refresh (`HttpOnly`, `Secure`, `SameSite=Lax/Strict`) for web clients.
- Device/session management:
  - single-session logout,
  - logout-all sessions support.

## Session and token controls
- Token rotation on refresh, revoke old refresh token.
- Session TTL split:
  - standard session,
  - extended session for “remember me”.
- Reuse detection (stolen token replay) invalidates session family.

## Password and account security
- `bcrypt` hashing with strong work factor.
- Password policy:
  - minimum length + complexity baseline,
  - deny common weak patterns.
- Password reset:
  - one-time, short-lived reset token,
  - hashed token storage,
  - replay prevention.
- Email verification path for new member/guest accounts where applicable.

## API security controls
- RBAC middleware per route and action (`CLUB_ADMIN`, `MEMBER`, `GUEST`).
- Ownership checks for member-scoped resources.
- Input validation (zod) for all request payloads.
- Brute-force protection on auth endpoints (rate limits + login attempt lockouts).
- CSRF protection for cookie-authenticated state-changing requests.
- CORS allowlist by environment.
- Standardized secure error responses (no sensitive leak).

## Data and infra security
- Secrets only in environment manager (no plaintext in repo).
- TLS everywhere (frontend <-> API and API <-> DB in production).
- Encryption at rest for DB/storage and secure backups.
- PII minimization and masked logging for sensitive fields.
- Audit logs for privileged mutations and auth events.

## Observability and incident readiness
- Structured logs with request IDs and actor IDs.
- Security event stream:
  - failed login spikes,
  - token replay detection,
  - privileged role changes.
- Alerts for suspicious authentication behavior and lockouts.

## Role policy constraints (locked)
- `CLUB_ADMIN`: full admin-panel operations and system configuration.
- `MEMBER`: own profile/bookings/history, user-side booking journey.
- `GUEST`: limited pre-auth/public interactions and conversion to member.
- No additional functional roles are assumed in endpoint authorization design.

## 4) Delivery Phases (Revised)

## Phase 1 - Parity Backbone (2-3 sprints)
### Scope
- Auth/session lifecycle (`/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`).
- Courts/slots/availability read + booking create/list/cancel with server-side revalidation.
- Payment record linkage (without `PENDING`) and member booking history.
- Base profile update + password change endpoints.
- Quote pipeline for member flow (`/bookings/quote`) tied to admin-managed pricing/inventory.
- Frontend contract stabilization:
  - normalize availability query key (`date`),
  - align booking create payload to backend contract,
  - align error object shape migration.

### Exit criteria
- Member booking journey works end-to-end using API only.
- Admin bookings and availability are persistent and consistent.
- Concurrent booking collision is prevented.

## Phase 2 - Admin Operations Completion (2-3 sprints)
### Scope
- Schedule slot-block persistence with actor/reason.
- Courts slot template and pricing management.
- Members/coaches/equipment full CRUD parity.
- Payments status workflows and invoice/history support.
- Notifications inbox operations.
- Partner enquiries workflow.
- Club settings and policy enforcement endpoints.
- Admin-to-member propagation testing for court/slot/pricing/inventory changes.

### Exit criteria
- All Admin modules operate against backend persistence.
- Role and ownership checks block unauthorized actions.

## Phase 3 - Reliability, Audit, Security Hardening (1-2 sprints)
### Scope
- Idempotency middleware/framework for critical writes.
- Comprehensive audit logging for admin and auth events.
- Outbox + worker for notifications/export side effects.
- Authentication hardening:
  - refresh rotation,
  - CSRF,
  - login lockout/rate limits,
  - suspicious session detection.
- Standardized error model and request correlation.

### Exit criteria
- Safe retries for booking/payment writes.
- Full audit trace for sensitive mutations.
- Core auth abuse scenarios are mitigated.

## Phase 4 - Scale and Production Excellence (continuous)
### Scope
- Query/index optimization and load profiling.
- Reporting materialization for heavy dashboard/report queries.
- RBAC matrix granularity expansion.
- Dead-letter retry strategy for async workers.
- Migration governance, backup/restore drills, runbook maturity.
- Ongoing security reviews and dependency patch cadence.

### Exit criteria
- SLO targets met (latency/error budgets).
- Repeatable, low-risk deployments and rollback workflows.

## 5) Execution Backlog by Workstream

## API contracts
- Publish OpenAPI spec (based on `api-surface-map.md`).
- Add contract tests for member + admin critical routes.

## Data
- Additive migrations first; strict constraints after backfill.
- Enforce exclusion constraint for booking overlap.

## Security
- Implement auth/session hardening checklist above.
- Add auth abuse telemetry and alerting.

## Platform
- Structured logging, request IDs, health/readiness probes.
- Worker runtime for outbox-driven side effects.

## QA
- E2E coverage for:
  - member booking journey,
  - admin booking/schedule/payment workflows,
  - admin updates reflected in member availability/quotes,
  - no-`PENDING` payment lifecycle consistency in both frontends,
  - notifications read-state flows,
  - auth/session expiry and refresh behavior.
