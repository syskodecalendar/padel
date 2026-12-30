# Mobile API v1

Tournament and loyalty endpoints are documented in [GROWTH_API.md](GROWTH_API.md),
including implemented capabilities and payment/checkout boundaries.

Render base URL: `https://YOUR_API_SERVICE.onrender.com/api/mobile/v1`.
Replace the hostname with the actual service URL from Render.
No shared demo customer account is created on Render; use your own registered staging customer.
The local website uses `/api`; both namespaces use the new staging database and services.
Use `Content-Type: application/json`. These endpoints accept and return JSON except
file content, which returns the stored content type.

## Authentication

```http
POST /api/mobile/v1/auth/login
Content-Type: application/json

{"email":"customer@example.com","password":"YOUR_CUSTOMER_PASSWORD"}
```

```json
{
  "code": "AUTHENTICATED",
  "accessToken": "<access JWT>",
  "refreshToken": "<refresh JWT>",
  "tokenType": "Bearer",
  "user": {"id":"<user id>","email":"customer@example.com","role":"MEMBER","fullName":"Local Test Member"}
}
```

Send `Authorization: Bearer <accessToken>` on protected requests. Access tokens
expire after 15 minutes by default; refresh sessions expire after 14 days.
Store tokens using iOS Keychain / Android Keystore-backed secure storage.
Mobile endpoints ignore browser auth cookies and do not set login cookies.

On an expired access token, call `POST /auth/refresh` with
`{"refreshToken":"<current refresh JWT>"}`. Save both replacement tokens. A refresh
token is usable once; serialize simultaneous refresh attempts. After a failed
refresh (401), clear tokens and show login.

For logout, call `POST /auth/logout` with the current refresh token in the same JSON
format, then clear stored tokens. The session and its mobile access tokens are
revoked immediately. `POST /auth/logout-all` uses bearer auth and revokes all of
the user's sessions. Revocation of existing browser access cookies takes effect
on refresh or access-token expiry under the inherited web behavior.

## Account endpoints

All paths below are relative to the mobile base URL.

| Method | Path | Authentication | Body / purpose |
| --- | --- | --- | --- |
| POST | `/auth/login` | Public | `email`, `password` |
| POST | `/auth/refresh` | Refresh token in JSON | `refreshToken` |
| POST | `/auth/logout` | Refresh token in JSON | `refreshToken` |
| POST | `/auth/logout-all` | Bearer | Revoke all sessions |
| GET | `/auth/me` | Bearer | Current profile |
| PATCH | `/auth/me` | Bearer | `fullName`, `email`, optional `phone` |
| POST | `/auth/change-password` | Bearer | `currentPassword`, `newPassword` |
| POST | `/auth/register/send-otp` | Public | `email`, `fullName`, optional `phone`, `skillLevel` |
| POST | `/auth/register/resend-otp` | Public | Same registration details; resend cooldown applies |
| POST | `/auth/register/verify-otp` | Public | `email`, six-digit `code`; returns `registrationToken` |
| POST | `/auth/register/complete` | Registration token | `registrationToken`, `password`; returns user and auth tokens |
| POST | `/auth/register/verify` | OTP | Alternative combined flow: `email`, `code`, `password`, `fullName`, optional `phone`, `skillLevel` |
| POST | `/auth/forgot-password/send-otp` | Public | `email` |
| POST | `/auth/forgot-password/verify-otp` | Public | `email`, `code`; returns `resetToken` |
| POST | `/auth/reset-password/complete` | Reset token | `resetToken`, `newPassword` |
| POST | `/auth/reset-password` | OTP | Alternative combined flow: `email`, `code`, `newPassword` |
| POST | `/auth/email-change/send-otp` | Bearer | `newEmail` |
| POST | `/auth/email-change/verify` | Bearer + OTP | `newEmail`, `code`, optional `fullName` |

Use the email-change OTP flow to verify a new address. Without configured staging email credentials, emails and
OTPs are printed in the private Render API logs for supervised testing. This preserves the original registration
flow and its rate limits; there is no public direct-registration bypass.

## Courts, bookings and content

| Method | Path | Authentication | Inputs / notes |
| --- | --- | --- | --- |
| GET | `/settings/public` | Public | Booking availability and enabled payment options |
| GET | `/about-facilities` | Public | Published facilities |
| GET | `/courts` | Public | Active courts |
| GET | `/courts/availability` | Public | Query `date=YYYY-MM-DD`; legacy slot list |
| GET | `/courts/{id}/slots` | Public | Legacy court slots |
| GET | `/courts/{id}/slot-templates` | Public | Court slot templates |
| GET | `/courts/{id}/rules` | Public | Booking rules |
| GET | `/equipment/bookable` | Public | Available booking add-ons |
| GET | `/bookings/window-options` | Public | Query `date`, optional `startTime=HH:mm`, optional `durationMinutes` |
| GET | `/bookings/day-fill` | Public | Query `from=YYYY-MM-DD`, `days=1..31` |
| GET | `/bookings/availability` | Public | Query `date=YYYY-MM-DD`; legacy availability |
| POST | `/bookings/quote` | Public | `courtId`, `startTime`, `durationMinutes`, optional `addonItems`, `offerId` |
| POST | `/bookings` | Bearer | Create booking; see below |
| GET | `/bookings` | Bearer | Own booking history; optional `status` |
| GET | `/bookings/{id}` | Bearer | Own booking details |
| POST | `/bookings/{id}/cancel` | Club admin policy | Customer receives `403 SELF_CANCEL_DISABLED` |
| POST | `/bookings/{id}/reschedule` | Bearer | `startTime`, `durationMinutes`; inherits existing booking policy |
| POST | `/bookings/{id}/release-unpaid` | Bearer | Release an eligible own unpaid booking |
| POST | `/bookings/{id}/payment-intent` | Bearer | Existing payment-intent endpoint |
| POST | `/bookings/abandon` | Public | Existing abandoned-checkout tracking schema |
| GET | `/offers/applicable` | Bearer | Query `courtId`, `startTime` |
| POST | `/offers/hints` | Public | Existing offer hints schema |
| GET | `/notifications` | Bearer | Current user's notifications |
| PATCH | `/notifications/{id}/read` | Bearer | Mark an own notification as read |
| PATCH | `/notifications/read-all` | Bearer | Mark all own notifications as read |
| GET | `/payments/available-providers` | Public | Enabled provider list |
| GET | `/payments/status/{lookupId}` | Bearer | Own payment status |
| GET | `/payments/invoices` | Bearer | Own invoices |
| POST | `/payments/create` | Bearer | `bookingId`; inherited gateway behavior |
| POST | `/payments/checkout/{id}/cancel` | Bearer | Cancel an eligible own pending checkout |
| GET | `/files/{id}` | Bearer | Accessible file metadata |
| GET | `/files/{id}/content` | Public or bearer | Access checked by file type and ownership |

Other administrative operations are excluded from the mobile namespace. Existing
endpoint schemas in `packages/shared-types/src/index.js` remain the source of truth
for optional fields. Booking IDs such as `BKNG-DDMMYY-XXXX` are strings, not UUIDs.

## Booking flow

1. Get `/settings/public` and `/bookings/window-options?date=YYYY-MM-DD`.
2. Select a returned `localTime`, then request window options with `startTime=HH:mm`.
3. Add `durationMinutes=60` (or a returned supported duration) to obtain eligible courts.
4. Get a quote; send the returned `startTimeIso` unchanged when creating the booking.
5. Create with a fresh `X-Idempotency-Key` and reuse that key only when retrying the
   same request. Generate a new key for each new booking.
6. Read the returned booking or payment state; do not treat a checkout draft as a
   completed booking.

```http
POST /api/mobile/v1/bookings
Authorization: Bearer <accessToken>
Content-Type: application/json
X-Idempotency-Key: <new UUID>

{
  "courtId": "<court UUID from window options>",
  "startTime": "<returned startTimeIso>",
  "durationMinutes": 60,
  "paymentMethod": "CASH_ON_ARRIVAL",
  "notes": "Local mobile test"
}
```

The server fills the member name/email from the signed-in account. Optional
`addonItems` use `{ "equipmentId": "<UUID>", "quantity": 1, "fulfillmentType": "RENT" }`.
The real website's cancellation and other business rules are preserved. This is an
initial API adapter over those services, not a rewrite of pricing/rescheduling rules.

## Response and integration notes

- Money fields ending in `Minor` are decimal strings containing integer units under
  the existing application's convention. The inherited BHD implementation uses 100
  minor units per BHD; confirm the required precision before changing payment handling.
- Database timestamps and `startTimeIso` are ISO strings. Club-local `HH:mm` times
  are separate values; use returned ISO values rather than constructing UTC offsets.
- Collections follow the inherited array/object shapes; universal pagination has not
  been introduced.
- Typical failures: 400 validation, 401 expired/missing auth, 403 permission/policy,
  404 missing resource, 409 booking conflict. Error bodies include `error` and may
  include `code`, validation details, and a request ID header.
- Password hashes and OTP/refresh-token hashes are removed from mobile JSON.
- Cash-on-arrival is suitable for local tests. Live BENEFIT, BenefitPay, Eazy and
  Apple Pay credentials and SDK/redirect integration have not been configured or
  tested for a native app. Their gateway-specific init/return/callback routes remain
  in the existing web API; do not assume a complete native payment integration.
- Push notifications (FCM/APNs), app-store builds, and production hosting are outside
  this development package. The notification API reads the existing database inbox.
