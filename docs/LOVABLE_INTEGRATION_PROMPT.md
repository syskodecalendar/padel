# Instructions to give Lovable

Replace `YOUR_API_SERVICE` with the actual deployed Render service hostname.
Provide the mobile API documentation alongside this prompt.

```text
Connect the existing Padel app's account and booking features to this external backend:

Base URL: https://YOUR_API_SERVICE.onrender.com/api/mobile/v1
The API documentation and Postman collection are attached/provided separately.

Keep the current UI. Use the Render API as the source of truth for accounts, courts,
availability, quotes, booking creation/history, equipment, and booking notifications.
Do not write bookings into the old Lovable database as a second independent store.
Leave tournaments and their current backend/auth/data links unchanged in this phase.
Do not add new tournament endpoints or migrate tournament data.

Authentication:
- POST /auth/login with email/password returns accessToken, refreshToken, tokenType,
  and user. Each app user signs in using their own account.
- Use Authorization: Bearer <accessToken> for protected requests.
- POST /auth/refresh with {refreshToken} returns replacement tokens. Serialize
  concurrent refresh requests and atomically replace both saved tokens.
- On failed refresh, clear the session and show login.
- POST /auth/logout with {refreshToken}; clear session data locally.
- Use /auth/register/send-otp, /auth/register/verify-otp and /auth/register/complete
  for customer registration; use the documented reset/email-change flows.
- Existing Lovable/Supabase JWTs are not accepted by this backend.
- Never use a shared admin JWT or password for customer operations. Never embed
  database credentials, JWT signing secrets or service account secrets in app code.
- For browser testing, keep tokens in memory. For persistent browser sessions,
  implement a per-user server session with secure HttpOnly cookies; do not store a
  shared refresh token in a project-wide secret or expose it in logs. For a genuine
  native build, use platform secure storage.

Availability and bookings:
- Fetch GET /settings/public and GET /courts.
- GET /bookings/window-options?date=YYYY-MM-DD returns selectable start times.
- Request again with startTime=HH:mm for durations, and with durationMinutes for
  eligible courts. Use the returned startTimeIso for quote and booking creation.
- POST /bookings/quote with courtId, startTime, durationMinutes and optional addonItems.
- POST /bookings with the same selection and paymentMethod: CASH_ON_ARRIVAL for now.
- Send a fresh X-Idempotency-Key for each distinct booking. Reuse only for retrying
  the exact same booking request; disable the submit button while pending.
- Use GET /bookings and GET /bookings/{id} for the signed-in user's booking data.
- Customer cancellation currently returns 403 SELF_CANCEL_DISABLED. Show the club
  contact instruction rather than presenting a successful cancellation.
- Use /equipment/bookable, /notifications and /offers/applicable as documented.
- Do not implement real payment SDK/redirect integration in this phase.

The existing /api/public/availability route has a different response contract;
adapt the UI or implement an adapter instead of only changing its base URL.
Do not replace /api/public/tournaments; tournaments remain unchanged.
Existing staff auth for /api/public/admin/bookings is not equivalent to Padel API
staff auth. All-booking operations must require a verified CLUB_ADMIN session.
The Padel booking list supports status filtering, not the old date-query contract;
adapt date filtering explicitly and do not assume date= is honored by the new list.

Test customer login, court/date selection, quote, create booking, refresh/reload
behavior, history, failed slot conflicts and logout against the actual Render URL.
Verify that a booking appears in the separate Padel admin database and that a second
customer cannot read the first customer's booking. Verify that tournaments still work
with their existing backend after the account/booking integration.
```

## Endpoint mapping

| Existing Lovable feature | Render API integration |
| --- | --- |
| `/api/public/availability?date=...&durationMinutes=90` | Adapt to the multi-step `/bookings/window-options` flow plus `/equipment/bookable` |
| Existing account login | Padel `/auth/*` endpoints for migrated account/booking features |
| Booking creation/history | `/bookings`, `/bookings/{id}` with per-user bearer auth |
| `/api/public/admin/bookings?date=...` | Staff-only integration; authenticate a Padel CLUB_ADMIN and adapt the date contract explicitly |
| `/api/public/tournaments` | Keep current implementation unchanged |

The existing Lovable preview origin is already entered in `.env.render.example`.
The backend URL cannot be filled in until the Render service is created.
