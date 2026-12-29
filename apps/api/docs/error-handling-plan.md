# API graceful error handling — audit and implementation plan

## Goal

Every failure path returns a JSON error with `code`, `error`, and `requestId`. The Node process must **not exit** on a single bad request, Prisma failure, or thrown exception in an async route.

## Current state (after foundation pass)

| Layer | Status |
|-------|--------|
| Async route wrapper (`Router` patch in `app.js`) | Done — all route handlers `.catch(next)` |
| Central `errorHandler` + `mapErrorForResponse` | Done — expanded |
| `HttpError` helper class | Done — `src/errors/httpError.js` |
| 404 for unknown routes | Done — `notFoundHandler` |
| Malformed JSON body | Done — via `SyntaxError` / `entity.parse.failed` mapping |
| Prisma known/validation/init errors | Done — common codes mapped |
| Zod validation errors | Done — `400` + `details` flatten |
| JWT errors | Done — `401` |
| Rate limit (429) | Done — if passed to `next` |
| Process `unhandledRejection` / `uncaughtException` | Done — log only, no `process.exit` |
| BigInt `res.json` serialization | Done — try/catch → `next(error)` |

## Standard error response shape

```json
{
  "code": "SLOT_HAS_BOOKING",
  "error": "Human-readable message",
  "requestId": "uuid",
  "details": {}
}
```

Optional domain fields (preserved when present): `addonIssues`, `equipmentId`, `bookingId`, etc.

## Implementation phases

### Phase 1 — Global infrastructure (complete)

- `HttpError` + `isOperationalError`
- `errorHandler` / `notFoundHandler`
- Router async guard
- Process-level safety nets

### Phase 2 — Route input validation (high priority)

Many routes still use manual `if (!field)` checks. Migrate to Zod (`@padel/shared-types` or route-local schemas) and **always** `safeParse` → `400` with flattened errors.

| Route module | Zod coverage today | Action |
|--------------|-------------------|--------|
| `bookingRoutes` | Strong | Keep; ensure domain errors use `statusCode` |
| `scheduleRoutes` | Partial | Extend |
| `offersRoutes` | Strong | Keep |
| `aboutFacilityRoutes` | Strong | Keep |
| `authRoutes` | Strong | Keep |
| `equipmentRoutes` | Partial | Add create/update schemas |
| `courtRoutes` | Weak | Add `courtWriteSchema` on POST/PUT |
| `memberRoutes` | Weak | Add member write schemas |
| `guestRoutes` | Weak | Add schemas |
| `coachRoutes` | Weak | Add schemas |
| `paymentRoutes` | Weak | Add schemas |
| `fileRoutes` | Weak | Add upload schema (size, mime, base64) |
| `settingsRoutes` | Weak | Add patch schema |
| `notificationRoutes` | Weak | Review |
| `adminManagementRoutes` | Weak | Review |
| `reportRoutes` | Weak | Validate query params |
| `partnerEnquiryRoutes` | Strong | Keep |

Pattern:

```javascript
const parsed = schema.safeParse(req.body);
if (!parsed.success) {
  return res.status(400).json({
    code: "VALIDATION_ERROR",
    error: "Invalid request",
    details: parsed.error.flatten()
  });
}
```

Or use `parseOrThrow(schema, data)` from [`src/utils/parseRequest.js`](../src/utils/parseRequest.js) so validation failures reach `errorHandler` as `VALIDATION_ERROR`.

**Route convention (enforced on new/changed routes):**

1. Mutating routes: `parseOrThrow(schema, req.body)` (or query schema for reports).
2. Business rules: `throw HttpError.conflict(...)` / `.notFound(...)` — not bare `throw new Error(...)`.
3. No per-handler `try/catch` that only re-serializes `error.statusCode`; let `errorHandler` format responses.
4. Email/notifications: `runSideEffect` from [`src/utils/sideEffects.js`](../src/utils/sideEffects.js) after the success response is sent (or fire-and-forget before `res.json` if the handler has not committed yet).

### Phase 3 — Service-layer operational errors (high priority)

Services should throw errors with `statusCode` + `code` (or `HttpError`) instead of bare `Error`.

| Service | Known throws | Action |
|---------|--------------|--------|
| `slotAvailabilityService` | `409` / `400` | Migrate to `HttpError` |
| `courtDeleteService` | `404` / `409` | Migrate to `HttpError` |
| `bookingPricingService` | `409` / `404` stock | Migrate to `HttpError` |
| `bookingPolicyService` | lead time / cancel | Audit |
| `bookingWindowService` | `400` | Audit |
| `authService` | `401` / `409` | Migrate to `HttpError` |
| `bookingReferenceService` | `409` sequence | Migrate to `HttpError` |
| `equipmentService` | — | N/A |
| `emailService` | may throw | Wrap; log; do not fail parent tx if non-critical |
| `notificationService` | fire-and-forget | `.catch` in routes (already partial) |
| `paymentService` | mock | Audit before real provider |

Helper:

```javascript
// src/utils/parseRequest.js
export function parseOrThrow(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw HttpError.badRequest("Request validation failed", "VALIDATION_ERROR", {
      details: result.error.flatten()
    });
  }
  return result.data;
}
```

### Phase 4 — Route handlers: stop swallowing errors (medium)

Audit for empty `catch { return; }` or `catch () => undefined` that hide failures from clients.

Examples to fix:

- `scheduleRoutes` block load in admin (client-side) — API routes should always return JSON errors
- Any `try/catch` that returns without `next(err)`

Pattern for expected domain failures in routes:

```javascript
try {
  await assertBookingSlotAllowed(...);
} catch (error) {
  if (isOperationalError(error)) {
    return res.status(error.statusCode).json({
      code: error.code,
      error: error.message,
      requestId: req.requestId
    });
  }
  throw error;
}
```

Long term: use `HttpError` only and let everything bubble to `errorHandler`.

### Phase 5 — Transactions and side effects (medium)

| Area | Risk | Mitigation |
|------|------|------------|
| `prisma.$transaction` | Uncaught rollback errors | Bubble to handler; map Prisma codes |
| `sendEmail` after booking | Failure could reject POST | Catch in route; log; optional 201 with warning flag |
| `notifyClubAdmins` | Same | Already often `.catch` — standardize |
| `writeAuditLog` | Failure on success path | Catch + log; don't fail user operation |
| File `fs.writeFile` | Disk errors | `500` / `503` with clear code |
| `clearBookingAddons` / stock | 409 | Keep; use `HttpError` |

### Phase 6 — Auth, CSRF, rate limits (low)

- `requireAuth` / `requireRole` — already return JSON (401/403); OK
- `verifyCsrfOrigin` — returns 403 JSON; OK
- `express-rate-limit` — ensure handler calls `next(err)` (default in v7) — verify in integration test

### Phase 7 — Database and startup (low)

- `db.js` — optional `$connect()` on boot with retry log (don't crash)
- Health check `GET /health` — optional `?deep=1` to ping DB and return `503` if down (process still alive)

### Phase 8 — Tests (ongoing)

| Test file | Covers |
|-----------|--------|
| `error-handler.middleware.test.js` | Prisma, Zod, JSON, HttpError, 404 |
| Per-route tests | 400 validation, 409 domain, 404 missing |
| Regression | DELETE court with bookings, block booked slot |

## Prisma code quick reference

| Code | HTTP | `code` |
|------|------|--------|
| P2002 | 409 | `UNIQUE_VIOLATION` |
| P2003 | 409 | `FOREIGN_KEY_VIOLATION` |
| P2025 | 404 | `NOT_FOUND` |
| P2024 | 503 | `DATABASE_TIMEOUT` |
| P2014 | 409 | `RELATION_VIOLATION` |
| Other | 500 | `DATABASE_ERROR` (dev shows `prismaCode`) |

## Checklist before merging new endpoints

1. Input validated with Zod (`safeParse` or `parseOrThrow`)
2. Service throws `HttpError` or `{ statusCode, code }` for business rules
3. No bare `throw new Error(...)` without status in user-facing paths
4. No empty catch blocks
5. Side effects (email, notifications) don't fail the main response unless required
6. Integration test for at least one failure path

## What will still log server-side but not crash

- Unhandled promise rejections outside Express (logged)
- Uncaught exceptions (logged)
- 5xx responses (logged with stack in non-production)

## Recommended order of work

1. Phase 1 (done)
2. Phase 2 + 3 in parallel by domain: bookings → courts/schedule → members/equipment → rest
3. Phase 4–5 as touch each file
4. Phase 8 tests alongside each domain
