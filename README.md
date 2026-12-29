# Padel Club — Render backend for the existing Lovable app

This copy deploys the Express API to Render's **native Node.js runtime**, using a
**new Render PostgreSQL database**. Docker is not required for this deployment.
The original live website and its database are separate from this staging setup.

Your existing Lovable interface will use these APIs for accounts and bookings.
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
| Pre-Deploy Command | `npm run render:migrate` |
| Start Command | `npm run render:start` |
| Health Check Path | `/health` |
| Node version | Environment variable `NODE_VERSION=24.24.0` |

Choose a paid Web Service plan supporting a persistent disk and pre-deploy commands.
This repository currently stores uploads on disk, so attach a persistent disk at
**`/var/data`**, and set `UPLOAD_ROOT_DIR=/var/data/uploads`.
No database or upload directory is created on your Windows machine by this route.

Render's ordinary service filesystem is ephemeral. Without persistent storage,
uploaded files would be lost on redeploy/restart. An object-storage integration
would be an alternative future change; it has not been added here.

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
| `UPLOAD_ROOT_DIR` | `/var/data/uploads` |
| `BOOTSTRAP_ADMIN_EMAIL` | Your chosen staging admin email |
| `BOOTSTRAP_ADMIN_PASSWORD` | Your unique password, at least 16 characters |
| `BOOTSTRAP_ADMIN_NAME` | Your chosen admin display name |

Keep these payment flags `false`: `BENEFIT_GATEWAY_ENABLED`, `BENEFIT_PAY_ENABLED`,
`BENEFIT_ENABLED`, `EAZY_GATEWAY_ENABLED`, and `EAZY_APPLE_PAY_ENABLED`.

Your current `FRONTEND_URL` value:

```text
https://id-preview--bb292fbb-14aa-4dfe-9622-9e83fd08f2c4.syskode.lovable.app
```

When the app is published, append its **actual** published origin, comma-separated
with no trailing slash. The suggested `padel-tour-club.lovable.app` URL has not been
confirmed, so it is not enabled in this package.

Render supplies `RENDER_EXTERNAL_URL`; startup uses it for `API_PUBLIC_BASE_URL` and
`API_PUBLIC_URL`. For a custom API domain, set both explicitly to the new HTTPS API
origin, without a trailing slash. Let Render provide `PORT`.

For example, generate each secret locally using Node.js:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Run this three times and put each result in a different secret variable in Render.
Do not paste database passwords, JWT secrets or shared admin passwords into Lovable.

## 5. First deployment

The build generates Prisma Client. Pre-deploy applies the complete independent
database baseline. Startup creates the new staging club, demo courts/equipment,
and **only your chosen admin account**. It creates no shared customer/demo login.
On later starts it retains database edits, accounts, bookings and the admin password.
Changing `BOOTSTRAP_ADMIN_PASSWORD` later does not reset an existing admin account;
use the normal password-change/reset API.

If the first startup is interrupted, it can retry an incomplete initial seed if no
customer data/bookings exist. It refuses to seed over an unmarked populated database.
The original, incomplete production migration history is retained for reference;
Render uses `apps/api/prisma/standalone/migrations` instead.

Open `https://YOUR_API_SERVICE.onrender.com/health` after deployment. The real
service URL comes from your Render dashboard; this package has not been deployed
to your account.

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

## Existing admin panel (optional)

The original React admin panel is included. To host it on Render as a Static Site:

| Setting | Value |
| --- | --- |
| Root Directory | Repository root |
| Build Command | `npm ci --include=dev && npm run build -w padel-club-admin` |
| Publish Directory | `apps/Admin Panel/dist` |
| Environment | `VITE_API_URL=https://YOUR_API_SERVICE.onrender.com/api` |
| Environment | `VITE_USE_MOCK_DATA=false` |
| Rewrite | `/*` to `/index.html`, action Rewrite |

Add its actual origin to the API's `FRONTEND_URL`. Use the chosen staging admin
credentials there. The admin panel uses cookie auth; for reliable cross-site
cookies, host admin and API under sibling HTTPS subdomains on a domain you control
(for example, `staging-admin.example.com` and `staging-api.example.com`). The
Lovable app's bearer-token API does not depend on those admin cookies.

## Validation and future changes

Run `npm run test:render` for configuration guards. Native build, fresh database
migration, bootstrap, authenticated HTTP calls and restart preservation were tested
against PostgreSQL 17 in the workspace. An actual Render deployment and a change
to your Lovable source have not been performed. Read `docs/RENDER_VALIDATION.md`.

Future schema changes need reviewed migrations in the standalone history, as well
as an updated canonical `prisma/schema.prisma`. Do not edit an applied baseline.

Official documentation:

- [Native Node.js services](https://render.com/docs/deploy-node-express-app)
- [Pre-deploy commands](https://render.com/docs/deploys)
- [Persistent disks](https://render.com/docs/disks)
- [Postgres extensions](https://render.com/docs/postgresql-extensions)
- [Lovable external API integration](https://docs.lovable.dev/integrations/any-api)
