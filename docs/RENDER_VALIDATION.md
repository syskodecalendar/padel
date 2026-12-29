# Render staging preparation — validation on 29 December 2026

Completed in the workspace, using the supplied native startup commands and a new
PostgreSQL 17 database named `padel_club_staging`:

- Native API build / Prisma Client generation: passed.
- Independent baseline migration from an empty database: passed.
- Initial bootstrap with a unique admin password supplied via environment: passed.
- 27 live HTTP checks: passed. Covered health, exact Lovable preview CORS preflight,
  rejected unknown origin, login/profile, courts/facilities/equipment, availability,
  quote, cash booking, idempotent retry, history/details, denial of another customer's
  booking, admin visibility, cancellation policy, rejected default local admin login,
  token refresh/replay rejection, logout and revoked access.
- Restart against the same database: passed. Existing member accounts and the
  cancelled test booking remained; bootstrap did not reset or replace them.
- 3 staging configuration guard tests: passed.
- 15 existing focused mobile/auth/isolation tests: passed after the Render changes.

The actual Render account has not been changed and no hosted service has been
created. Render build infrastructure, persistent disk mounting, native Windows
development, the Lovable app's source, physical devices, real email delivery and
payment gateways have not been exercised. The exact Lovable preview origin was
tested as an HTTP Origin header; the Lovable app itself has not been modified.

Uploads use the existing file-based implementation. The Free service uses temporary
storage; external durable object storage has not been added.
The inherited application's wider business rules have not undergone a full audit.
Tournaments remain in the current Lovable implementation and were not migrated.


## Combined admin dashboard update

- `npm run render:build`: passed. Builds Prisma Client and the existing admin UI
  for `/admin/`, with relative `/api` requests and mock mode disabled.
- `npm run test:render`: 5 tests passed, covering the service-origin allowance,
  HTML/deep-link routing, static assets, API 404 isolation and missing-build errors.
- 15 focused mobile/auth/isolation regression tests: passed.
- 38 real HTTP checks against a new PostgreSQL 17 staging database: passed.
  Included built dashboard documents/assets, admin cookie login, actual mobile OTP
  signup and cash booking, and visibility of those records in the exact bootstrap
  response consumed by the admin Members and Bookings pages.
- Fresh staging owner permissions include financial, export and audit report scopes.
  Existing accounts keep their current permissions.

A real browser could not launch because this workspace blocks required Unix
sockets. Browser rendering/navigation and visual review remain to be checked on
Render after deployment. HTTP cookie tests used a local HTTP fixture with secure
cookies disabled; Render configuration continues to require the documented
`COOKIE_SECURE=true` setting over HTTPS. No changes were made in the user's Render
account, Lovable source, or live database.
