# Backend Domain Architecture (Node + Express)

This file describes the target architecture.
Current implementation is still route-centric under `src/routes/*.js` and partially integrated with frontend.

## Architectural Style

- Modular monolith (Express modules by bounded context) with clear service/repository boundaries.
- PostgreSQL as system of record.
- Transactional outbox for async effects (notifications, exports, webhooks).

## Bounded Contexts

1. `identity-access`
   - users, credentials, sessions, refresh rotation, RBAC guards
2. `clubs-settings`
   - club profile and booking policy configuration
3. `courts-slots`
   - courts, slot templates, day-level slot blocks, availability projections
4. `bookings`
   - booking lifecycle, conflict checks, pricing orchestration, cancellation/reschedule
5. `payments`
   - payment intents/records, status transitions, gateway webhook processing
6. `members`
   - member profile and relationship views (bookings/payments)
7. `coaches`
   - coach profile, availability windows, assigned sessions
8. `equipment-addons`
   - inventory catalog, stock controls, booking add-on references
9. `notifications`
   - feed query + read-state operations + dispatch hooks
10. `reports`
    - dashboard aggregates, report projections, CSV export generation
11. `partner-enquiries`
    - inbound leads, status updates, admin notes
12. `audit`
    - immutable audit logging and actor/event metadata

## Proposed Folder Shape

```txt
apps/api/src
  modules/
    identity-access/
    clubs-settings/
    courts-slots/
    bookings/
    payments/
    members/
    coaches/
    equipment-addons/
    notifications/
    reports/
    partner-enquiries/
    audit/
  shared/
    db/
    middleware/
    errors/
    validation/
    auth/
    idempotency/
    outbox/
```

## Service Boundaries

- Route handlers only parse/validate request and call application services.
- Application services coordinate transactions and cross-module calls.
- Repositories isolate SQL/ORM persistence concerns.
- Policy engine methods encapsulate booking/payment/settings rule checks.

## Data and Event Flow

```mermaid
flowchart TD
    memberUi[MemberFrontend] --> api[ExpressAPI]
    adminUi[AdminPanelFrontend] --> api
    api --> authMod[IdentityAccess]
    api --> bookingsMod[Bookings]
    api --> courtsMod[CourtsSlots]
    api --> paymentsMod[Payments]
    api --> membersMod[Members]
    api --> reportsMod[Reports]
    bookingsMod --> pg[(PostgreSQL)]
    courtsMod --> pg
    paymentsMod --> pg
    authMod --> pg
    bookingsMod --> outbox[OutboxTable]
    paymentsMod --> outbox
    outbox --> workers[BackgroundWorkers]
    workers --> notifMod[Notifications]
    workers --> reportsMod
```

## Cross-Cutting Components

- `auth middleware`: identity extraction + role checks.
- `request context`: request id, actor, club id, correlation metadata.
- `idempotency middleware`: capture/replay for write endpoints.
- `audit middleware/service`: structured audit events for admin writes.
- `outbox dispatcher`: eventual side effects (notification/email/export).

## Compatibility Note (Current API)

Existing routes in `src/routes` can be incrementally migrated to the module structure without breaking clients by preserving endpoint signatures and introducing versioning only when contract changes are unavoidable.

## Current Integration Snapshot

- `apps/Admin Panel` is primarily local-state driven (`AppDataContext`) and does not yet consume most API modules.
- `apps/padel-pro-management-os` currently integrates:
  - `GET /courts`
  - `GET /bookings/availability` (query mismatch to resolve)
  - `POST /bookings`
  - auth endpoints in partial flows
- Settings, partner enquiries, equipment APIs, and notification read-state APIs are target modules and should be rolled out with explicit frontend integration tasks.
