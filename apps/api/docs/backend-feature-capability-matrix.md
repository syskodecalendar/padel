# Backend Feature Capability Matrix

This document maps visible frontend behavior to backend capabilities required for full functional parity.

## Sources
- `apps/Admin Panel/src/App.tsx`
- `apps/Admin Panel/src/pages/**`
- `apps/padel-pro-management-os/src/App.jsx`
- `apps/padel-pro-management-os/src/pages/**`
- `apps/padel-pro-management-os/src/components/booking-flow/**`

## Matrix

| Frontend area | User-visible feature | Frontend source today | Required backend capability | Gap to parity |
|---|---|---|---|---|
| Member Auth | Register, login, logout, persistent session | Mixed (API + local auth state shortcut) | Auth endpoints, password hashing, access+refresh tokens, session revocation | Login page should always use backend login; remove local-only bypass |
| Member Booking | Step flow: date -> slot -> duration -> court -> add-ons -> confirm | API-backed in `BookingContext` | Availability service, booking quote logic, atomic booking creation, idempotency | Resolve `dateId` vs `date` query mismatch and payload contract mismatches |
| Member Booking History | Upcoming/past bookings, cancel booking | Local page state | Member-scoped booking query, cancellation endpoint with policy checks | Wire page to `/bookings` and cancel endpoint |
| Member Profile/Settings | Update profile and password | Local simulated saves | Account profile update endpoint, password change endpoint, validation | Replace local success simulation with API mutations |
| Admin Auth | Protected routes and account menu actions | Local auth context | Role-aware auth middleware, `/auth/me`, logout-all sessions | Integrate admin panel with backend auth/session |
| Dashboard | KPI cards, revenue/utilization charts, alerts | Local computed from mock data | Aggregation endpoints with date-range filters and summary projections | Replace local aggregates with reports endpoints |
| Bookings Admin | Search/filter/list, create/edit/cancel, drawer details | Local state + mock data | Booking CRUD, filtered query API, conflict-safe writes, linked payment sync | Build admin data adapter and map filters to API queries |
| Schedule Admin | Calendar view, day-level slot blocks with reason | Local state + `sessionStorage` blocks | Day-level schedule query, slot block CRUD with actor+reason | Persist schedule holds server-side |
| Courts Admin | Court CRUD, slot template setup, slot pricing/toggles | Local state + mock data | Court CRUD + slot template CRUD + per-slot pricing/rule persistence | Synchronize admin updates to member availability/quotes |
| Members Admin | Member CRUD + linked bookings/payments | Local state + mock data | Member service + relation endpoints | Migrate to API while preserving drawer relation views |
| Coaches Admin | Coach CRUD, availability, sessions | Local state + mock data | Coach CRUD + availability/session endpoints | Route and backend integration still partial |
| Equipment Admin | Equipment CRUD, low-stock handling | Local state + mock data | Inventory CRUD + stock constraint checks + low-stock projections | Add API and reservation consistency with bookings |
| Payments Admin | Payment list/filter, status updates, invoice history | Local state + mock data | Payment ledger API, status transition API, invoice list endpoints | Align payment statuses to canonical set (no pending) |
| Reports | Booking/payment breakdown, utilization, top courts, exports | Local calculations | Reporting aggregates + CSV export endpoint | Backend-driven date-range aware reports needed |
| Notifications | Read/unread tabs, mark read/all, clear read | Local state + mock data | Notification feed API + read-state mutation endpoints | Build read-state endpoints and wire tabs |
| Partner Enquiry | List/filter, status/notes workflow | Local state + mock data | Partner enquiry CRUD workflow endpoints | Add public submit + admin workflow endpoints |
| Settings | Club settings and booking policy management | Local state + mock data | Club settings read/write API with policy schema validation | Enforce policies server-side in booking flows |

## Capability Prioritization

### P0 parity-critical
- Auth/session lifecycle
- Availability + booking create/cancel
- Courts + slots read/write
- Payments status and booking linkage
- Member booking history

### P1 admin operations
- Notifications state management
- Equipment/coach/member admin relations
- Schedule block persistence
- Partner enquiry workflow

### P2 reliability and insight
- Export jobs
- Advanced reporting materialization
- Full audit and idempotency history browsing
