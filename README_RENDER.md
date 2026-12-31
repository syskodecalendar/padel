# Padel Club — admin dashboard and mobile API on Render

This copy deploys the Express API to Render's **native Node.js runtime**, using a
**new Render PostgreSQL database**. The full admin dashboard is served at `/admin/`
on the same service. Docker is not required for this deployment.
The original live website and its database are separate from this staging setup.

Your existing Lovable interface will use these APIs for accounts and bookings.

Tournament and loyalty administration is available at `/admin/tournaments` and
`/admin/loyalty`. See [the implemented Lovable API contract](docs/GROWTH_API.md)
and [validation/deployment notes](docs/GROWTH_VALIDATION.md). Loyalty starts
disabled until you review its rules. Tap settlement and automatic points-at-checkout
discounts are separate integration work; the API capability response makes this explicit.
Tournaments remain in the existing Lovable implementation for this phase.

## 1. Upload the source to a private GitHub repository

Extract this ZIP and put the **contents** of `padel-club-render` at the repository
root, so `package.json` is at the root. GitHub Desktop on Windows is suitable for
uploading this project. Keep `.gitignore`; do not upload real `.env` files.
The `.env.render.example` template is intentionally safe to commit.

If you only deploy through Render, Node.js/PostgreSQL/Docker do not need to run on
your Windows computer. Install Node.js 24 LTS if you want to edit/test with npm
locally. The previous Docker-based `local:*` commands are optional and are not
used for the Render deployment.

## 2. Create a NEW Render Postgres database

In Render, choose **New > Postgres**:

| Setting | Value |
| --- | --- |
| Service name | `padel-club-staging-db` (or your preferred new name) |
| Database name | **`padel_club_staging`** |
| PostgreSQL version | `17` |
| Region | Use the same region as the API Web Service |

Copy its **Internal Database URL** into the API service's `DATABASE_URL`.
Use the new database only. Do not supply the existing live database URL.
The startup scripts validate the database name and refuse the original live name.

## 3. Create a native Node.js Web Service

Connect the private GitHub repository in **New > Web Service**.

| Render setting | Value |
| --- | --- |
| Runtime / Language | **Node** |
| Root Directory | Leave blank (repository root) |
| Build Command | `npm ci --include=dev && npm run render:build` |
| Pre-Deploy Command | Leave empty on the Free plan |
| Start Command | `npm run render:migrate && npm run render:start` |
| Health Check Path | `/health` |
| Node version | Environment variable `NODE_VERSION=24.24.0` |

Choose the **Free** Web Service plan for this client demo. Set
`UPLOAD_ROOT_DIR=/tmp/padel-uploads`; no disk is required. Accounts and bookings
are stored in the separate PostgreSQL database and survive web-service restarts.
Uploaded image files are temporary and can disappear after restart/redeploy/sleep.
Free Render Postgres expires after 30 days, so use this for the client demonstration.
The API may take about a minute to wake after 15 minutes of inactivity.

For durable uploads later, attach a paid persistent disk at `/var/data` and change
`UPLOAD_ROOT_DIR` to `/var/data/uploads`, or add external object storage.

## 4. Add environment variables in Render

Use `.env.render.example` as the checklist. Set these before the first deployment:

| Variable | Value |
| --- | --- |
| `APP_PROFILE` | `render-staging` |
| `NODE_ENV` | `production` |
| `LOCAL_ISOLATED` | `false` |
| `NODE_VERSION` | `24.24.0` |
| `DATABASE_URL` | Internal connection URL for the new database |
| `JWT_ACCESS_SECRET` | New random secret, at least 32 characters |
| `JWT_REFRESH_SECRET` | A different new random secret |
| `JWT_REGISTRATION_SECRET` | A third new random secret |
| `FRONTEND_URL` | Exact Lovable preview origin shown below |
| `COOKIE_SECURE` | `true` |
| `UPLOAD_ROOT_DIR` | `/tmp/padel-uploads` for the Free demo |
| `BOOTSTRAP_ADMIN_EMAIL` | Your chosen staging admin email |
| `BOOTSTRAP_ADMIN_PASSWORD` | Your unique password, at least 16 characters |
| `BOOTSTRAP_ADMIN_NAME` | Your chosen admin display name |
| `SEED_DEMO_TOURNAMENTS` | Optional. `true` adds the original tournament examples and start-now/finished showcases once |
| `SEED_DEMO_SYSTEM` | Optional. `true` populates the full fictional client demo at startup: customers, bookings, mock payments, loyalty, vouchers, tournaments and reporting activity. Can also be run by the owner from Dashboard → Demo data. See [DEMO_DATA_POPULATION.md](docs/DEMO_DATA_POPULATION.md). |

Keep these payment flags `false`: `BENEFIT_GATEWAY_ENABLED`, `BENEFIT_PAY_ENABLED`,
`BENEFIT_ENABLED`, `EAZY_GATEWAY_ENABLED`, and `EAZY_APPLE_PAY_ENABLED`.

Your current `FRONTEND_URL` value:

```text
https://id-preview--bb292fbb-14aa-4dfe-9622-9e83fd08f2c4.syskode.lovable.app
```

When the app is published, append its **actual** published origin, comma-separated
with no trailing slash. The suggested `padel-tour-club.lovable.app` URL has not been
confirmed, so it is not enabled in this package.

Render supplies `RENDER_EXTERNAL_URL`; startup also allows this exact origin for
admin cookie-authenticated API requests. It uses the URL for `API_PUBLIC_BASE_URL` and
`API_PUBLIC_URL`. For a custom API domain, set both explicitly to the new HTTPS API
origin, without a trailing slash. Let Render provide `PORT`.

For example, generate each secret locally using Node.js:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Run this three times and put each result in a different secret variable in Render.
Do not paste database passwords, JWT secrets or shared admin passwords into Lovable.

## 5. First deployment

The build generates Prisma Client and builds the existing admin UI under `/admin/`.
The start command applies the independent baseline before starting the service.
Startup creates the new staging club, demo courts/equipment,
and **only your chosen admin account**. It creates no shared customer/demo login.
On later starts it retains database edits, accounts, bookings and the admin password.
Changing `BOOTSTRAP_ADMIN_PASSWORD` later does not reset an existing admin account;
use the normal password-change/reset API. Freshly bootstrapped owner accounts have
financial, export and audit report scopes. Existing accounts retain their current
permissions; adjust those through Admin Management if needed.

If the first startup is interrupted, it can retry an incomplete initial seed if no
customer data/bookings exist. It refuses to seed over an unmarked populated database.
The original, incomplete production migration history is retained for reference;
Render uses `apps/api/prisma/standalone/migrations` instead.

After deployment, open **`https://YOUR_API_SERVICE.onrender.com/admin/`**.
The service root `/` also redirects there. Log in with your chosen
`BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`.

The panel includes Dashboard, Members, Bookings, Schedule, Courts, Payments,
Equipment, Offers, Reports, Notifications and Settings. Accounts and bookings
created via the mobile API load from the same database; refresh the panel to see
new activity. Cash-on-arrival payments appear pending until staff confirms payment.

The health check remains `https://YOUR_API_SERVICE.onrender.com/health`, and mobile
uses `/api/mobile/v1`. Both the admin UI and API share the same origin, so no separate
frontend service, VITE_API_URL variable, or third-party browser cookie is required.
The real service URL comes from your Render dashboard. Changes on a feature branch
need to be merged into the branch configured in Render, then redeployed.

For new customer signup/reset emails, configure a **new staging Mailgun credential**
and sender domain. Until configured, the inherited email service prints OTPs/emails
in the private Render API logs; this mode is for supervised staging tests only.
Use `CASH_ON_ARRIVAL` for booking tests. Real card/BenefitPay/Apple Pay integration
is disabled in this staging profile.

## 6. Give the API contract to Lovable

Provide Lovable with:

- The actual base URL: `https://YOUR_API_SERVICE.onrender.com/api/mobile/v1`.
- `docs/MOBILE_API.md` for request/response examples and authentication.
- `postman/Padel-Club-Mobile.postman_collection.json` for executable examples.
- The instructions in `docs/LOVABLE_INTEGRATION_PROMPT.md`.

The Lovable app currently has `/api/public/*` routes. Those belong to its existing
backend; they are not this Render API. Lovable must adapt the booking/account calls
to this API, or implement a server-side adapter translating between the contracts.
Avoid keeping independent booking writes in both databases.

Authentication is also separate: a Lovable/Supabase/staff session token is not a
Padel API JWT. Wire the login UI to the Padel login/OTP endpoints for the migrated
account and booking features. Leave tournaments and any existing tournament
authentication/data links unchanged; their migration and cross-system identity
mapping are deferred.

## Admin dashboard build and routing

`render:build` bundles the real admin UI with `VITE_API_URL=/api`,
`VITE_USE_MOCK_DATA=false` and asset/router base `/admin/`. Those values are forced
by the build command for this combined deployment. Deep links such as
`/admin/bookings` and `/admin/reports/revenue` support browser refresh.

The dashboard and all its data endpoints still require normal admin authentication.
Unauthenticated visitors get the login page; serving the frontend bundle does not
expose the protected API data. Unknown `/api/*` paths remain JSON 404 responses.

## Validation and future changes

Run `npm run test:render` for configuration guards. Native build, fresh database
migration, bootstrap, authenticated HTTP calls and restart preservation were tested
against PostgreSQL 17 in the workspace. Dashboard HTML/assets, admin cookie login, and shared mobile/admin data were tested
through HTTP against a fresh staging database. Browser launch is blocked by the
workspace sandbox, so visual review is pending on the deployed Render URL.
An actual Render deployment and a change to your Lovable source have not been performed. Read `docs/RENDER_VALIDATION.md`.

Future schema changes need reviewed migrations in the standalone history, as well
as an updated canonical `prisma/schema.prisma`. Do not edit an applied baseline.

Official documentation:

- [Native Node.js services](https://render.com/docs/deploy-node-express-app)
- [Pre-deploy commands](https://render.com/docs/deploys)
- [Persistent disks](https://render.com/docs/disks)
- [Postgres extensions](https://render.com/docs/postgresql-extensions)
- [Lovable external API integration](https://docs.lovable.dev/integrations/any-api)
