# Deployment And Rollback Runbook

## Pre-Deploy
- Confirm `DATABASE_URL` points to target DB for the target environment.
- Confirm secrets are supplied by environment manager (no hardcoded credentials in repo).
- Backup database before migrations.
- Verify migration SQL in `apps/api/prisma/migrations`.

## Deploy Order
1. Deploy API code.
2. Run `npx prisma migrate deploy` in `apps/api`.
3. Run seed only when bootstrap data is needed:
   - `npm run prisma:seed -w apps/api`
4. Deploy frontend apps:
   - `apps/Admin Panel`
   - `apps/padel-pro-management-os`
5. Verify CORS allowlist includes deployed frontend origins.

## Smoke Tests
- `GET /health`
- Login and `GET /api/auth/me`
- Member integrated flow checks:
  - `GET /api/courts`
  - `GET /api/bookings/availability` (with correct query key expected by API)
  - `POST /api/bookings`
  - `POST /api/auth/refresh` cookie flow
- Admin critical flow checks:
  - court create/update
  - booking create/cancel
  - payment status update (no pending status)
- Verify reports and CSV export.
- Mark as post-implementation checks if not yet wired: settings, partner enquiries, equipment, notifications read-state.

## Rollback
- Rollback API app to previous image/build.
- Restore DB snapshot if schema/data rollback is required.
- Re-run smoke tests on restored version.

