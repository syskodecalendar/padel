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

The paid-service/disk settings in the guide match the current file-based upload
implementation. Object storage and a free-service upload alternative were not added.
The inherited application's wider business rules have not undergone a full audit.
Tournaments remain in the current Lovable implementation and were not migrated.
