# API Surface Map for Frontend Parity

Base path convention: `/api`

Companion architecture reference:
- `apps/api/docs/booking-flow-architecture.md`

Status legend used in this document:
- `CURRENT`: already called by frontend code
- `PLANNED`: required for parity but not yet integrated in frontend/API
- `GAP`: frontend call shape and backend expectation are currently mismatched

## 1) Auth and Sessions

- `CURRENT` `POST /auth/register`
- `CURRENT` `POST /auth/login` (called in register flow; login page still has local shortcut path)
- `CURRENT` `POST /auth/refresh`
- `CURRENT` `POST /auth/logout`
- `CURRENT` `POST /auth/logout-all`
- `CURRENT` `GET /auth/me`
- `CURRENT` `PATCH /auth/me`
- `CURRENT` `POST /auth/change-password`
- `PLANNED` `POST /auth/forgot-password`
- `PLANNED` `POST /auth/reset-password`

## 2) Courts, Slots, Availability

- `CURRENT` `GET /courts`
- `POST /courts` (admin)
- `PUT /courts/:id` (admin)
- `DELETE /courts/:id` (admin)
- `GET /courts/:id/slots`
- `POST /courts/:id/slots` (admin)
- `PUT /courts/:id/slots/:slotId` (admin)
- `DELETE /courts/:id/slots/:slotId` (admin)
- `PLANNED` `GET /courts/availability?date=YYYY-MM-DD&duration=...`
- `PLANNED` `POST /courts/slot-blocks`
- `PLANNED` `DELETE /courts/slot-blocks/:blockId`

## 3) Bookings

- `CURRENT` `GET /bookings` (member booking context list call)
- `CURRENT` `POST /bookings` (member booking create call)
- `PLANNED` `POST /bookings/quote` (server-authoritative pricing + inventory checks before final create)
- `GET /bookings/:id`
- `PATCH /bookings/:id` (edit/reschedule fields)
- `POST /bookings/:id/cancel`
- `POST /bookings/:id/complete`
- `POST /bookings/:id/payment-intent`

Availability endpoint used by member app:
- `CURRENT` `GET /bookings/availability`
- `GAP` frontend sends `dateId`, backend currently expects `date` query key.

Query filters expected for admin:
- `search`
- `courtId`
- `status`
- `paymentStatus`
- `date`
- `dateFrom`
- `dateTo`

## 4) Payments

- `GET /payments`
- `POST /payments`
- `PATCH /payments/:id/status`
- `GET /payments/invoices`
- `POST /payments/:id/capture` (optional provider flow)
- `POST /payments/:id/refund` (optional provider flow)

Canonical payment status set (no pending):
- `CONFIRMED`, `FAILED`, `CANCELLED`, `REFUNDED`

## 5) Members and Coaches

### Members
- `GET /members`
- `GET /members/:id`
- `POST /members` (admin)
- `PATCH /members/:id` (admin)
- `DELETE /members/:id` (admin)
- `GET /members/:id/bookings`
- `GET /members/:id/payments`
- `GET /members/me/profile`
- `PUT /members/me/profile`

### Coaches
- `GET /coaches`
- `POST /coaches` (admin)
- `PUT /coaches/:coachId` (admin)
- `DELETE /coaches/:coachId` (admin)
- `POST /coaches/:coachId/availability` (admin)
- `PUT /coaches/:coachId/availability/:availabilityId` (admin)
- `DELETE /coaches/:coachId/availability/:availabilityId` (admin)
- `GET /coaches/sessions/all` (admin)
- `POST /coaches/sessions` (admin)
- `PUT /coaches/sessions/:sessionId` (admin)
- `DELETE /coaches/sessions/:sessionId` (admin)

## 6) Equipment and Add-ons (to add where missing)

- `PLANNED` `GET /equipment`
- `PLANNED` `POST /equipment` (admin)
- `PLANNED` `PATCH /equipment/:id` (admin)
- `PLANNED` `DELETE /equipment/:id` (admin)
- `PLANNED` `GET /addons`
- `PLANNED` `PUT /addons` (admin bulk upsert)

## 7) Notifications

- `PLANNED` `GET /notifications` (feed/read model used by Admin UI)
- `CURRENT` `POST /notifications/announce`
- `PLANNED` `POST /notifications/mark-read`
- `PLANNED` `POST /notifications/mark-all-read`
- `PLANNED` `DELETE /notifications/read`

## 8) Reports and Export

- `GET /reports/revenue`
- `GET /reports/utilization`
- `GET /reports/memberships`
- `GET /reports/bookings`
- `GET /reports/export` (CSV)
- `GET /reports/dashboard` (recommended aggregate endpoint)

## 9) Settings and Partner Enquiries

- `PLANNED` `GET /settings`
- `PLANNED` `PUT /settings`
- `PLANNED` `POST /partner-enquiries`
- `PLANNED` `GET /partner-enquiries` (admin)
- `PLANNED` `PATCH /partner-enquiries/:id` (admin status/notes)

## Contract Requirements

- Standard error shape:
  - `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`
- Compatibility note:
  - current member `api/client.js` expects top-level `error` string fallback; migrate frontend to nested shape in same release as API change.
- Pagination shape for list endpoints:
  - `{ "items": [...], "page": 1, "pageSize": 20, "total": 135 }`
- Date/time transport:
  - ISO 8601 UTC timestamps for persisted events
  - explicit date fields (`YYYY-MM-DD`) for schedule filters
