# Admin field mapping matrix

Canonical write mapping from **Admin Panel** (`apps/Admin Panel`) and **member OS** (`apps/padel-pro-management-os`) form and action surfaces to API payloads and Prisma columns. Read-only, filter-only, and UI-only fields are listed at the end.

**Column legend**

| Column | Meaning |
| --- | --- |
| Frontend field | Label or state key in the submitting UI |
| App | `Admin` or `Member OS` |
| API key | JSON body field sent on write |
| Endpoint | HTTP route (prefix `/api`) |
| DB target | Primary persisted column or JSON path |
| Notes | Create vs update, transforms, disabled UI, or gaps |

---

## Shared authentication and profile

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| email | Admin, Member OS | `email` | `POST /auth/login` | — | Session only; validated by `loginSchema` |
| password | Admin, Member OS | `password` | `POST /auth/login` | — | Admin UI min 4 chars; API min 1 |
| rememberMe | Admin | — | — | — | Client storage only (`padel_admin_session` / login prefill) |
| fullName (register) | Member OS | `fullName` | `POST /auth/register` | `User.fullName` | Min 2 chars |
| email (register) | Member OS | `email` | `POST /auth/register` | `User.email` | |
| password (register) | Member OS | `password` | `POST /auth/register` | `User.passwordHash` | Min 8 chars in UI and API |
| skillLevel | — | `skillLevel` | `POST /auth/register` | `MemberProfile.skillLevel` | Optional; not in Member OS register form |
| reset email | Admin | `email` | `POST /auth/forgot-password` | — | No DB write in current handler |
| name / fullName | Admin (Account), Member OS (Settings) | `fullName` | `PATCH /auth/me` | `User.fullName` | |
| email (profile) | Admin (Account), Member OS (Settings) | `email` | `PATCH /auth/me` | `User.email` | |
| phone, role | Admin (Account) | — | — | — | Disabled in UI; not sent |
| current password | Admin, Member OS | `currentPassword` | `POST /auth/change-password` | `User.passwordHash` | Admin min 4 on new password in UI; API min 8 |
| new password | Admin, Member OS | `newPassword` | `POST /auth/change-password` | `User.passwordHash` | Member OS min 8 in UI |
| avatar file | Admin (Account) | upload body | `POST /files/upload` | `FileAsset` | `ownerType=USER_AVATAR`, `ownerId=User.id`; profile PATCH does not send file id |
| — | Admin | — | `POST /auth/logout` | `AuthSession` | Revokes session |
| — | Admin | — | `POST /auth/logout-all` | `AuthSession` | Revokes all sessions for user |

---

## File uploads (cross-cutting)

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| filename | Admin | `filename` | `POST /files/upload` | `FileAsset.originalName` | |
| mimeType | Admin | `mimeType` | `POST /files/upload` | `FileAsset.mimeType` | jpeg, png, webp, pdf, csv |
| file bytes | Admin | `base64Data` | `POST /files/upload` | filesystem + `FileAsset.storageKey` | Max 5 MB per file; Express JSON limit 6 MB |
| ownerType | Admin | `ownerType` | `POST /files/upload` | `FileAsset.ownerType` | `USER_AVATAR`, `COURT_IMAGE`, `EQUIPMENT_IMAGE` |
| ownerId | Admin | `ownerId` | `POST /files/upload` | `FileAsset.ownerId` | Court / equipment / user id |
| purpose | Admin | `purpose` | `POST /files/upload` | `FileAsset.purpose` | e.g. `gallery`, `thumbnail`, `profile` |
| visibility | Admin | `visibility` | `POST /files/upload` | `FileAsset.visibility` | Default `PRIVATE` |
| court gallery ids | Admin | `rules.images[]` | `PUT /courts/:id` | `Court.rules` JSON | File ids after upload; read via `GET /files/:id/content` |

---

## Club settings

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| timezone | Admin | `timezone` | `PUT /settings` | `ClubSettings.timezone` | |
| currency | Admin | `currencyCode` | `PUT /settings` | `ClubSettings.currencyCode` | UI label `currency` |
| bookingLeadTime | Admin | `leadTimeMinutes` | `PUT /settings` | `ClubSettings.leadTimeMinutes` | Minutes |
| cancellationHours | Admin | `cancellationCutoffMinutes` | `PUT /settings` | `ClubSettings.cancellationCutoffMinutes` | UI hours × 60 |
| maxBookingsPerMember | Admin | `maxActiveBookingsPerMember` | `PUT /settings` | `ClubSettings.maxActiveBookingsPerMember` | |
| autoConfirm | Admin | `autoConfirmBookings` | `PUT /settings` | `ClubSettings.autoConfirmBookings` | |
| clubName | Admin | `clubName` | `PUT /settings` | `ClubSettings.metadata.clubName` | |
| address | Admin | `address` | `PUT /settings` | `ClubSettings.metadata.address` | |
| phone | Admin | `phone` | `PUT /settings` | `ClubSettings.metadata.phone` | |
| email | Admin | `email` | `PUT /settings` | `ClubSettings.metadata.email` | Club contact, not user login |
| website | Admin | `website` | `PUT /settings` | `ClubSettings.metadata.website` | |
| websiteLanguage | Admin | `websiteLanguage` | `PUT /settings` | `ClubSettings.metadata.websiteLanguage` | |
| emailNotifications | Admin | `emailNotifications` | `PUT /settings` | `ClubSettings.metadata.emailNotifications` | |
| smsNotifications | Admin | `smsNotifications` | `PUT /settings` | `ClubSettings.metadata.smsNotifications` | |
| overdueReminders | Admin | `overdueReminders` | `PUT /settings` | `ClubSettings.metadata.overdueReminders` | |

Upsert also writes `ClubSettingsHistory` when a prior row exists.

---

## Courts and court slots

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| name | Admin | `name` | `POST /courts`, `PUT /courts/:id` | `Court.name` | |
| description | Admin | `surface` | `POST /courts`, `PUT /courts/:id` | `Court.surface` | Default `Padel` when empty |
| baseHourlyPrice (derived) | Admin | `basePrice` | `POST /courts`, `PUT /courts/:id` | `Court.basePrice` | From slot row prices in form |
| indoorOutdoor (implicit) | Admin | `isIndoor` | `POST /courts`, `PUT /courts/:id` | `Court.isIndoor` | Always `true` in current Admin save |
| facilities | Admin | `rules.facilities` | `POST /courts`, `PUT /courts/:id` | `Court.rules` | String array |
| gallery images | Admin | `rules.images` | `PUT /courts/:id` | `Court.rules` | After `POST /files/upload` |
| courtType, status toggle | Admin | — | — | — | UI state; not sent on court PUT |
| slot dayOfWeek | Admin | `dayOfWeek` | `POST /courts/:id/slots` | `CourtSlot.dayOfWeek` | 0–6; one row per day per template row |
| slot startTime / endTime | Admin | `startTime`, `endTime` | `POST /courts/:id/slots` | `CourtSlot.*` | Replace-all: delete existing slots then create |
| slot isPeak | Admin | `isPeak` | `POST /courts/:id/slots` | `CourtSlot.isPeak` | Always `false` in Admin |
| slot capacity | Admin | `capacity` | `POST /courts/:id/slots` | `CourtSlot.capacity` | Always `4` in Admin |
| slot price, isBlocked | Admin | — | — | — | Disabled in form; not in slot POST |

---

## Bookings

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| courtId | Admin, Member OS | `courtId` | `POST /bookings` | `Booking.courtId` | |
| date + startTime | Admin, Member OS | `startTime` | `POST /bookings` | `Booking.startTime` | ISO datetime; Member OS builds from date id + time |
| duration | Admin, Member OS | `durationMinutes` | `POST /bookings` | `Booking.durationMinutes` | Admin form stores minutes |
| member / player name | Admin, Member OS | `playerName` | `POST /bookings` | `User.fullName` | Upsert guest/member user |
| member email | Admin, Member OS | `playerEmail` | `POST /bookings` | `User.email` | Admin falls back to `member@local.test` |
| memberId | Admin, Member OS | `memberId` | `POST /bookings` | — | Optional UUID; Member OS sends when role is MEMBER |
| guestVerified | Admin, Member OS | `guestVerified` | `POST /bookings` | `GuestProfile.emailVerified` | Admin always `true`; Member OS `false` for guests |
| equipment add-ons | Admin | — | — | — | UI only; not in Admin create/patch payload |
| startTime (edit) | Admin | `startTime` | `PATCH /bookings/:id` | `Booking.startTime` | |
| duration (edit) | Admin | `durationMinutes` | `PATCH /bookings/:id` | `Booking.durationMinutes`, `endTime` | |
| status (edit) | Admin | `status` | `PATCH /bookings/:id` | `Booking.status` | `CONFIRMED` / `COMPLETED` / `CANCELLED` |
| paymentStatus (edit) | Admin | `paymentStatus` | `PATCH /bookings/:id` | `Booking.paymentStatus` | `CONFIRMED` / `FAILED` / `CANCELLED` |
| notes (edit) | Admin | `notes` | `PATCH /bookings/:id` | `Booking.cancelReason` | API maps `notes` → `cancelReason` |
| memberId, courtId (edit) | Admin | — | — | — | Not resent on patch |
| cancel reason | Admin, Member OS | `reason` | `POST /bookings/:id/cancel` | `Booking.cancelReason`, status | Admin default `Cancelled by admin`; Member OS `Cancelled by member` |
| mock booking labels | Member OS | `courtName`, `slotLabel`, `dateLabel`, `totalAmount` | `POST /bookings` | — | Mock mode only; not sent to real API |

Create also creates `Payment`, `BookingStatusEvent`, and may enqueue `OutboxEvent`. Optional header `x-idempotency-key` on create.

**API quote (not wired in either frontend UI):** `POST /bookings/quote` accepts `courtId`, `durationMinutes`, `addonItems[]`, `offerId`.

---

## Payments

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| status | Admin | `status` | `PATCH /payments/:id/status` | `Payment.status` | `CONFIRMED` / `CANCELLED` / `FAILED`; may sync `Booking.paymentStatus` |
| transactionMeta | — | `transactionMeta` | `PATCH /payments/:id/status` | `Payment.transactionMeta` | Not sent from Admin UI |
| bookingId | — | `bookingId` | `POST /payments` | `Payment.bookingId` | Created server-side with booking; Member OS does not call directly |

List filters (status, method, date range) are query-only in Admin.

---

## Members

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| firstName + lastName | Admin | `fullName` | `POST /members`, `PATCH /members/:id` | `User.fullName` | Concatenated in UI |
| email | Admin | `email` | `POST /members`, `PATCH /members/:id` | `User.email` | |
| phone | Admin | `phone` | `POST /members`, `PATCH /members/:id` | `MemberProfile.preferences.phone` | |
| status | Admin | — | — | — | Disabled; not sent |
| skillLevel | — | `skillLevel` | `POST /members`, `PATCH /members/:id` | `MemberProfile.skillLevel` | API supports; Admin form does not expose |

**Member OS profile:** `PATCH /auth/me` only (`fullName`, `email`). `PUT /members/me/profile` (`skillLevel`, `preferences`) exists on API but is not used by Member OS Settings.

---

## Coaches

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| firstName + lastName | Admin | `fullName` | `POST /coaches`, `PUT /coaches/:coachId` | `Coach.fullName` | |
| bio | Admin | `bio` | `POST /coaches`, `PUT /coaches/:coachId` | `Coach.bio` | |
| specialization | Admin | `specialties` | `POST /coaches`, `PUT /coaches/:coachId` | `Coach.specialties` | Single select → one-element array |
| email, phone, status, availability, certifications | Admin | — | — | — | Disabled in UI |

**API only (no Admin form):** `POST /coaches/:coachId/availability`, `PUT/DELETE` availability rows, `POST /coaches/sessions`, session `PUT/DELETE`.

---

## Equipment

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| name | Admin | `name` | `POST /equipment`, `PUT /equipment/:id` | `Equipment.name` | |
| code | Admin | `code` | `POST /equipment`, `PUT /equipment/:id` | `Equipment.code` | Unique per `clubId`; seed keys `racket` / `ball` / `towel` |
| quantity | Admin | `quantityTotal` | `POST /equipment`, `PUT /equipment/:id` | `Equipment.quantityTotal` | |
| inUse | Admin | `quantityReserved` | `POST /equipment`, `PUT /equipment/:id` | `Equipment.quantityReserved` | Create + update when `<= quantityTotal` |
| hourlyRate | Admin | `hourlyRate` | `POST /equipment`, `PUT /equipment/:id` | `Equipment.hourlyRateMinor` | × 100 on server; **flat per booking unit** in quote/create |
| currencyCode | Admin | `currencyCode` | `POST /equipment`, `PUT /equipment/:id` | `Equipment.currencyCode` | Defaults from club on create |
| status | Admin | `status` | `POST /equipment`, `PUT /equipment/:id` | `Equipment.status` | `ACTIVE` / `INACTIVE` |
| condition | Admin | `condition` | `POST /equipment`, `PUT /equipment/:id` | `Equipment.condition` | Uppercase |
| lowStockThreshold | Admin | `lowStockThreshold` | `POST /equipment`, `PUT /equipment/:id` | `Equipment.lowStockThreshold` | |
| notes | Admin | `notes` | `POST /equipment`, `PUT /equipment/:id` | `Equipment.notes` | |
| image file | Admin | upload body | `POST /files/upload` | `FileAsset` | `ownerType=EQUIPMENT_IMAGE`; separate from equipment PUT |
| available | Admin / Member | derived | `GET /equipment`, `GET /equipment/bookable` | — | `quantityTotal - quantityReserved` |

**API only:** `POST /equipment/reserve`, `POST /equipment/release/:reservationId` (booking inventory; not in Admin equipment form). `GET /equipment/bookable` (member booking add-ons). Booking cancel releases reserved stock via `clearBookingAddons`.

---

## Offers

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| title | Admin | `title` | `POST /offers`, `PUT /offers/:id` | `Offer.title` | |
| description | — | `description` | `POST /offers`, `PUT /offers/:id` | `Offer.description` | API supports; Admin modal does not send |
| discountType | Admin | `discountType` | `POST /offers`, `PUT /offers/:id` | `Offer.discountType` | `FLAT` / `PERCENTAGE` |
| discountValue | Admin | `discountValue` | `POST /offers`, `PUT /offers/:id` | `Offer.discountValueMinor` or `discountPercentBps` | Flat × 1000; percent × 100 bps on server |
| activeFromDate / activeToDate | Admin | `activeFromDate`, `activeToDate` | `POST /offers`, `PUT /offers/:id` | `Offer.activeFromDate`, `activeToDate` | |
| daysOfWeek | Admin | `daysOfWeek` | `POST /offers`, `PUT /offers/:id` | `Offer.daysOfWeek` | JSON array |
| startTime / endTime | Admin | `timeWindows[]` | `POST /offers`, `PUT /offers/:id` | `OfferTimeWindow` | Replace-all on update |
| courtIds | Admin | `courtIds` | `POST /offers`, `PUT /offers/:id` | `OfferCourt` | Parsed from `courtIdsRaw`; often empty (no modal control) |
| status | Admin | `status` | `POST /offers`, `PUT /offers/:id` | `Offer.status` | `ACTIVE` / `INACTIVE` |
| priority | Admin | `priority` | `POST /offers`, `PUT /offers/:id` | `Offer.priority` | In form state; not shown in modal |

---

## Partner enquiries

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| name, company, email, phone, sponsorshipGoal | — | same keys | `POST /partner-enquiries` | `PartnerEnquiry.*` | Public create; not in Admin Panel |
| status | Admin | `status` | `PATCH /partner-enquiries/:id` | `PartnerEnquiry.status` | Uppercase enum |
| adminNotes | Admin | `adminNotes` | `PATCH /partner-enquiries/:id` | `PartnerEnquiry.adminNotes` | Trimmed or `null` |

Patch also appends `PartnerEnquiryUpdate` and audit log.

---

## Admin management

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| fullName | Admin | `fullName` | `POST /admin-management/admins`, `PATCH /admin-management/admins/:id` | `User.fullName` | |
| email | Admin | `email` | `POST /admin-management/admins`, `PATCH /admin-management/admins/:id` | `User.email` | |
| status | Admin | `status` | `POST /admin-management/admins`, `PATCH /admin-management/admins/:id` | `AdminPermission.status` | `ACTIVE` / `INACTIVE` |
| permissions | Admin | `permissions` | `POST /admin-management/admins`, `PATCH /admin-management/admins/:id` | `AdminPermission.permissions` | Page visibility string array |
| phone, role | Admin | — | — | — | Disabled in UI |
| — | Admin | — | `DELETE /admin-management/admins/:id` | `AdminPermission` / user | Deactivate admin |

---

## Schedule blocks

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| court (from slot) | Admin | `courtId` | `POST /schedule/blocks` | `SlotBlock.courtId` | From selected slot’s court |
| selected date | Admin | `blockDate` | `POST /schedule/blocks` | `SlotBlock.blockDate` | `YYYY-MM-DD` |
| blockReason | Admin | `reason` | `POST /schedule/blocks` | `SlotBlock.reason` | Default `Blocked by admin` |
| slotTemplateId | — | `slotTemplateId` | `POST /schedule/blocks` | `SlotBlock.slotTemplateId` | API optional; Admin does not send |
| — | Admin | — | `POST /schedule/blocks/:id/release` | `SlotBlock.releasedAt` | Unblock |

---

## Notifications

| Frontend field | App | API key | Endpoint | DB target | Notes |
| --- | --- | --- | --- | --- | --- |
| — | Admin | — | `PATCH /notifications/:id/read` | `Notification.isRead` | Mark one read |
| — | Admin | — | `PATCH /notifications/read-all` | `Notification.isRead` | Mark all read |

**API only:** `POST /notifications/announce` (`subject`, `message`), membership renewal job trigger.

---

## Destructive and non-form writes (Admin)

| Action | Endpoint | DB effect |
| --- | --- | --- |
| Delete court | `DELETE /courts/:id` | `Court` cascade |
| Delete court slot | `DELETE /courts/:id/slots/:slotId` | `CourtSlot` |
| Delete member | `DELETE /members/:id` | `User` / profile |
| Delete coach | `DELETE /coaches/:coachId` | `Coach` |
| Delete equipment | `DELETE /equipment/:id` | `Equipment` |
| Delete offer | `DELETE /offers/:id` | `Offer` + children |

Reports export uses `GET /reports/export` (read-only download URL in Admin client).

---

## UI-only, disabled, or display-only fields

| Area | Fields | Behavior |
| --- | --- | --- |
| Admin users | phone, role | Disabled on create/edit |
| Account | phone, role | Read-only on save; `GET /auth/me` exposes `phone` |
| Coaches | availability | Disabled with API hint; contact fields persist |
| Notifications | `category` | Hydrated as `System` for all rows |
| Member OS booking | mock-only display fields | Not sent when not in mock mode |
| Membership plans | plan CRUD | Deferred — API only |
| Guest triage | admin UI | Deferred — API only |
| Notification announce | compose UI | Deferred — mark-read only |

---

## Member OS vs Admin booking create

| Concern | Admin Panel | Member OS (live API) |
| --- | --- | --- |
| Auth on create | Admin session (`CLUB_ADMIN`) | Member or guest session |
| `memberId` | Selected member id or null | User id when `role === 'MEMBER'`, else null |
| `guestVerified` | Always `true` | `false` for non-members |
| `playerName` / `playerEmail` | From member row or fallbacks | From session user |
| Cancel reason text | `Cancelled by admin` | `Cancelled by member` |
| Add-ons / offers | Sent via `addonItems` on create; quote optional | `POST /bookings/quote` then create with `addonItems` |

---

## Gap register (parity program)

| Flow | Layer | Status |
| --- | --- | --- |
| Admin booking on behalf of member | API | Fixed — `memberId` resolves `Booking.userId` for `CLUB_ADMIN` |
| Booking staff notes | Schema/API/Admin | Fixed — `Booking.notes`; PATCH separate from `cancelReason` |
| Club settings enforcement | API | Fixed — policy service uses `ClubSettings` lead time, max bookings, cancellation minutes |
| Schedule slot blocks | API/Admin | Fixed — `slotTemplateId` on blocks; templates on courts |
| Court facilities / status / indoor | API/Admin | Fixed — hydrate `rules.facilities`; PUT `isActive` / `isIndoor`; `basePriceMinor` |
| Equipment condition / notes / rate on edit | API/Admin | Fixed |
| Payment customer / method | API/Admin | Fixed — booking user join; method mapping |
| Coach contact fields | Schema/API/Admin | Fixed |
| Member status | Schema/API/Admin | Fixed |
| Offers description / courts / priority | Admin | Fixed |
| Member OS quote + addons | Member OS | Fixed — live quote + `addonItems` on create |
| Password min length | Admin/Member OS | Fixed — UI min 8 |
| Club name vs metadata | API | Fixed — `PUT /settings` syncs `Club.name` |
| Court slot template pricing | API/Admin | Fixed — quote/create use template `priceMinor`; courts save templates |
| Booking edit add-ons | API/Admin | Fixed — PATCH `addonItems` replaces add-ons and re-quotes |
| Auto-confirm bookings | API | Fixed — `autoConfirmBookings` gates initial `paymentStatus` |
| Member aggregates | Admin hydration | Fixed — totals/last booking from bookings; plan name from memberships |
| Refunded payments | Admin | Fixed — `REFUNDED` status in drawers and hydration |
| Partner enquiry history | API/Admin | Fixed — `updates` in list + drawer |
| Membership plans CRUD | API/Admin | Deferred — API exists; Admin UI not built |
| Notification announce compose | Admin | Deferred — mark-read only |
| Guest admin triage UI | API/Admin | Deferred — `guestRoutes` API only |

Per-flow acceptance: create → refresh → reopen → edit → refresh for courts, bookings, members, equipment, offers, settings, schedule blocks, and Member OS booking cancel.

---

## Related docs

- Entity shapes, relations, and display surfaces: `apps/Admin Panel/docs/entity-data-schema.md`
- Prisma models: `apps/api/prisma/schema.prisma`
- Shared booking validation: `packages/shared-types` (`bookingCreateSchema`, `bookingCancelSchema`)
