# Local development validation — 29 December 2026

## Completed checks

- Installed the locked workspace dependencies with `npm ci --ignore-scripts`;
  generated Prisma Client explicitly using the setup command.
- Created a new empty PostgreSQL 17 database using the independent local baseline.
- Ran database initialization twice; the second run retained existing local data.
- Started the Express API and both Vite development servers using `local:start`.
- Passed 24 live HTTP checks covering health, frontend HTML, customer login/profile,
  public data, court availability, quote, cash booking, idempotent retry, booking
  history/details, shared visibility in web admin, cancellation policy, admin
  cancellation, refresh rotation, rejected replay, logout and revoked access.
- Passed 15 focused tests covering mobile token transport, browser cookie compatibility,
  CSRF checks, session validity, password-hash filtering and local isolation guards.
- Built the admin panel and customer website successfully. Both builds report
  pre-existing large JavaScript bundle warnings.

## Scope and limits

Docker was not installed in the validation environment, so the live checks used
PostgreSQL 17 directly, on the same local port and database name used by Compose.
The Compose definition is supplied for installation on your computer; Docker Desktop
startup itself was not exercised here. No application was installed on your computer
by these checks.

Real payment gateways, production email delivery, physical mobile devices, push
notifications and app-store builds were not tested. The 24 checks are a functional
smoke test, not a full audit of the inherited application's business rules.

The original migration history fails from an empty database because it references
missing tables. A separate local current-schema baseline resolves local setup;
the production history was not changed or executed against any live database.
