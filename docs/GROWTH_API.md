# Tournament and loyalty integration for Lovable

Implemented contract, version 1. Deploy the branch and its migrations before connecting the app. This document replaces the proposed growth endpoint list in the earlier design brief. Existing auth and ordinary booking APIs remain documented in [MOBILE_API.md](MOBILE_API.md).

Customer base: `https://padel-club-api-nero.onrender.com/api/mobile/v1`.
Admin UI: `/admin/tournaments` and `/admin/loyalty` on that service.
Staff API: `/api/admin/v1/tournaments` and `/api/admin/v1/loyalty`, with the existing admin cookie session.

The mobile app is customer-only. Do not put staff credentials or staff actions in it. All these modules are restricted to the separate Render staging/local profile; no live-system URL or database is used.

## Transport and capability check

Use `Authorization: Bearer <customer access token>` on protected customer requests. Native refresh/session behavior is unchanged. New successful reads/mutations return `{data: ...}`. Lists return `{data: [...], meta: {nextCursor: null | string}}`; pass `?cursor=...&limit=30` (maximum 100). Inherited endpoints keep their existing shapes. Failures use `{code,error,requestId}`. Pass exact version numbers for administrative updates.

Send `X-Idempotency-Key: <fresh UUID>` for entry creation and reward redemption. Retry the same request with the same key; never reuse a key for a different action. The backend rejects mismatched payloads and serializes capacity/stock/points mutations.

`GET /capabilities` is public and returns:

```json
{"data":{"contractVersion":1,"tournaments":true,"loyalty":true,"tournamentPayments":["STAFF_CASH","STAFF_WAIVER","FREE","LOYALTY_POINTS","BHD_AND_POINTS"],"tapSettlement":false,"rewardFulfillment":"CLUB_DESK","loyaltyCheckoutDiscount":false,"push":false}}
```

These capability limitations matter: the existing Lovable Tap test checkout is not yet connected to tournament settlement or reward discounts. Do not manufacture a paid state, send `paid:true`, mark an ordinary cash booking paid after a Tap redirect, or call an invented Tap route. Keep the Tap source/functions intact and arrange a server-side verified adapter separately. Current staff cash actions record cash that was actually received; waivers are audited. Refund recording requires a real external refund reference and does not itself send money.

## Tournament customer routes

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/tournaments` | Published/archived events with category summaries |
| GET | `/tournaments/:eventId` | Details, categories, availability, published draw, standings and placements |
| GET | `/tournaments/:eventId/draw` | Published teams and matches per category |
| GET | `/tournaments/:eventId/standings` | Published group tables |
| GET | `/tournaments/:eventId/matches` | Published fixtures/results |
| GET | `/tournaments/:eventId/winners` | Published placements only |
| POST | `/tournaments/:eventId/entries` | Authenticated player/captain creates a singles/doubles entry, hold or waitlist request |
| POST | `/tournament-entries/:entryId/pay-points` | Customer authorizes and pays only their own loyalty-points share |
| GET | `/me/tournament-prizes` | Own prize awards and fulfilment/correction statuses |
| GET | `/me/tournament-entries` | Current customer's entries as captain or partner only |
| POST | `/tournament-invitations/:entryId/respond` | Invited partner accepts or declines |
| POST | `/waitlist-offers/:entryId/respond` | Captain accepts/declines a promoted waitlist offer |
| POST | `/tournament-entries/:entryId/withdraw` | Own withdrawal before registration closes and draw lock; later requests go through the club |

`draw`, `standings`, `matches` and `winners` accept optional `categoryId`. Public calls resolve the only configured club, or accept a public `clubId` query when multiple clubs exist. Signed-in calls always use the account's club.

Registration payload:

```json
{
  "categoryId":"<published category ID>",
  "teamName":"Sara & Omar",
  "partnerEmail":"registered-partner@example.com",
  "acceptedTerms":true
}
```

For doubles, both players must already have accounts in the same club. Unknown/ineligible partner lookup returns a generic registration error; the app must not expose a directory of customer contact details. The server infers the captain from the token. It snapshots roster display names and prevents either player from joining two active teams in the same category. A partner name typed into a form is not an accepted invitation.

For singles (`playType:SINGLES`), omit `partnerEmail`; the token owner is the sole player, partnerId is null and partnerStatus is NOT_REQUIRED. The same three tournament formats apply. Singles is a club format, not standard federation doubles.

Invitation / waitlist-offer response: `{"accept":true}` or `{"accept":false}`. Withdrawal: `{"reason":"Unable to attend"}`.

Entry fields include `id`, `categoryId`, `teamName`, `roster`, `captainId`, `partnerId`, `status`, `partnerStatus`, `approvalStatus`, `paymentStatus`, `amountFils`, `holdExpiresAt` and `checkedInAt`.

- `HELD`: invitation/approval/payment incomplete. Display the actual required action and deadline.
- `WAITLIST`: no reserved team place; no payment request.
- `OFFERED`: a place was promoted from the waitlist; the captain must explicitly accept before the hold expires.
- `CONFIRMED`: partner accepted (or singles), eligibility approved and all player fee shares settled/waived/not required.
- `EXPIRED` / `WITHDRAWN`: inactive entry. Any paid points shares are returned to their original payers; received cash becomes `paymentStatus: REFUND_DUE` until staff record its external refund.

Free categories confirm after partner acceptance (or immediately for singles) and any required approval. Fees are split across doubles players; each pays their own points share and staff record each BHD receipt. Both components for all players must be settled. Honorary/free passes waive the whole entry fee. Tap is not an alternative settlement path in this contract yet.

Before `drawPublishedAt`, public bracket/roster collections are empty. Before `winnersPublishedAt`, public placements are empty. Do not derive/publish your own winners ahead of staff approval.

Formats: `KNOCKOUT`, `ROUND_ROBIN`, `GROUP_KNOCKOUT`. Match data includes `stage`, `group`, `round`, `position`, team IDs, `nextMatchId`, `nextSlot`, `startsAt`, `endsAt`, `courtId`, status/outcome and set-score tuples such as `[[6,4],[6,3]]`. Dates are ISO UTC; display in event timezone (Asia/Bahrain). Null opponents are unresolved feeder matches or explicit byes; a bye has `outcome: BYE`.

Standings include table points, matches played/won/lost, sets/games for/against and differences. A win gives two table points; no fabricated set/game score is assigned for a walkover/retirement. Statistical ties use head-to-head mini-table, set difference, game difference, sets won, games won and an audited official tie order. `unresolvedTie` means staff must resolve it before final qualification/placements. These points are not loyalty points.

## Loyalty customer routes

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/loyalty/tiers` | Published terms/tiers and programme enabled flag |
| POST | `/loyalty/enroll` | Accept terms and create the customer's account/card |
| GET | `/loyalty/me` | Own balance, tier, qualification and expiry summary |
| GET | `/loyalty/me/card` | Own card number/name/tier and QR payload |
| POST | `/loyalty/me/card/report-lost` | Suspend own card; staff replacement retains history |
| GET | `/loyalty/me/transactions` | Own immutable history; optional `kind` filter and cursor |
| GET | `/loyalty/me/referrals` | Own referral code, invited count and qualified awards |
| GET | `/loyalty/rewards` | Current published catalog; empty/disabled when programme is off |
| GET | `/loyalty/rewards/:rewardId` | Published reward details |
| POST | `/loyalty/rewards/:rewardId/redeem` | Spend points atomically and issue an account-bound voucher |
| GET | `/loyalty/me/redemptions` | Own issued/fulfilled/cancelled/expired rewards |

Enrollment: `{"acceptedTerms":true,"birthday":"05-18","referralCode":"<optional referral code>"}`. Birthday is optional MM-DD; collect with consent. Referral/birthday are captured at enrollment, not repeatedly editable to farm awards. Programme starts disabled; the admin must review and publish rules/terms. An unenrolled customer receives `404 LOYALTY_NOT_ENROLLED`; show enrollment, not a fictional zero balance.

Render the exact `qrPayload` returned by the card endpoint as a QR code. It is an opaque identity such as `padel-loyalty:PTC-...`, not an authentication credential or permission to spend. Lost/replaced old codes stop resolving. Keep physical-card operations in admin. Wallet passes/NFC are not implemented.

Summary balances: `availablePoints`, `debtPoints`, `pendingPoints`, `reservedPoints`, `expiringPoints`, `expiryWindowDays`, `lifetimeEarned`, `qualifyingPoints`, `tier`, `nextTier`. Current catalog redemptions consume points at issue, so pending/reserved are zero; no checkout reservation feature is advertised. Display negative/recoverable balances after refunded earning that has already been spent. Do not allow redemption until the server permits it.

Rewards specify `pointsCost`, `type`, `valueFils`, stock, per-member limit, validity, availability dates and terms. For desk-only rewards, redeem with an empty JSON body and a unique idempotency key. Response includes voucher `id`, `code`, `expiresAt`, `status` and a snapshot of the reward's title/terms/value. It is account-bound. Staff fulfill desk-only rewards at the club. Desk-only rewards do not change an invoice or discount a Tap charge. Bookable court-time rewards support the direct and prepaid-voucher journeys described below; both validate actual court availability.

Campaigns support multipliers, signup, birthday, qualified referral, tournament participation and winner bonuses. The highest eligible campaign of each type is used. Signup is once/account, birthday once/year, referral once/qualifying referred account, event awards once/publication version. Reopening published results posts award reversals. Bonuses do not qualify for tiers. Tier multipliers and effective programme rule versions apply to booking earning; redemption does not reduce qualification.

## Customer feedback

`POST /feedback` (Bearer token) accepts one of these exact bodies. Ratings are whole numbers from 1 to 5; messages are limited to 2,000 characters.

- Booking and court: `{"type":"BOOKING","bookingId":"...","rating":5,"message":"optional"}`. Own booking only, after its end time, once per booking.
- Tournament: `{"type":"TOURNAMENT","eventId":"...","rating":4,"message":"optional"}`. Confirmed players only, after the event ends, once per event.
- General: `{"type":"GENERAL","message":"required, 3+ characters","rating":5}`. Rating is optional; at most 10 per customer in 24 hours.

`GET /me/feedback` lists the customer's own submissions (paginated). `/capabilities` returns `feedback:true`. Expected errors: `BOOKING_NOT_FOUND`, `EVENT_NOT_FOUND`, `FEEDBACK_NOT_READY`, `FEEDBACK_NOT_ALLOWED`, `FEEDBACK_EXISTS`, `FEEDBACK_LIMIT`.

Staff review it at `/admin/feedback` with the `feedback` page permission. Staff notes and handling status are never returned to customers. The **Push prototype** button on the admin Notifications page is a visual preview only and sends nothing.

## Admin workflow

1. **Tournaments:** create event → add categories → publish registration → accept/approve teams → record received cash/waiver if applicable → seed → generate unpublished draw → review → publish → schedule → approve results → publish winners. Resolve table ties before qualifiers/placements. Use entry exports, chart printing and audit history.
2. **Loyalty:** review rules/terms → enable → enroll customers with consent → create rewards/campaigns → inspect shared account/card/history → fulfill vouchers or record justified adjustments. The worker reconciles booking transitions and expiry after restarts; the Reconcile button supports manual catch-up.
3. **Admin access:** Owner, Super Admin and legacy full admins always have Tournaments, Loyalty and Feedback. Other staff need the `tournaments`, `loyalty` or `feedback` page permission. Section access includes its actions; there are not yet separate cashier/scorer/adjustment approval subroles. Existing owner permissions are interpreted to include the new sections without reseeding or changing their password.

The UI calls `/api/admin/v1/tournaments` for events, categories, entries and matches and `/api/admin/v1/loyalty` for programme, accounts, cards, rewards, campaigns, redemptions, reports and audits. Inputs are validated, changes audited and version conflicts rejected. Review the route source for exact staff mutation bodies; customers never call this namespace.

## Money, booking sync and notifications

New entry/reward monetary fields end in `Fils`: integer **1,000 = BHD 1.000**. The inherited booking `*Minor` fields remain exponent 2; the earning adapter explicitly multiplies those integer units by ten for BHD `pricingVersion:1`. It does not rewrite old booking amounts. New fee BHD 1.001 is `1001` fils. Other booking pricing versions/currencies need an explicit adapter; they are not guessed.

Points post only after a booking is both paid and completed, after enrollment and under an enabled rule version effective at that activity. Database triggers queue booking/payment transitions durably. Duplicate processing cannot award twice. Cancellation/unpaid/refunded transitions reverse earning and referral bonuses through compensating entries; already-expired earning is not turned into debt. No user-editable balance is authoritative.

Tournament matches reserve actual court intervals. Database guards check booking conflicts in both write directions and player overlaps/rest intervals. The existing window-options/slot-validation services include match reservations. Continue using `/bookings/window-options` for the app's main booking flow. Older raw availability routes have inherited semantics and should not be used to reconstruct a separate availability engine.

Committed entry/draw/schedule/winner/earning/redemption events create shared in-app notifications readable through the existing notifications API. Native push, SMS and email delivery for these new events are not implemented. Do not imply push works merely because the APK declares notification permission.

## Delivery boundaries and testing

This is the first implemented admin/API release. The earlier design brief also described extended options not shipped here: automatic schedule optimization, manual drag-and-drop draw placement, third-place playoffs, result certificates/media generation, partner replacement after entry, Tap settlement, automatic points-at-checkout discounts, wallet passes/NFC, push and granular per-action approval roles. Hide those controls until their capabilities and real endpoints exist. The current admin supports manual validated scheduling, fixed rosters, winner/runner-up (and full league placements), CSV entry export and printable charts/cards.

Old Lovable tournament/points data has not been automatically migrated or deleted. Inventory/export it, map actual customer IDs, reconcile counts/balances and perform a deliberate demo cutover. Do not dual-write to a second ledger or bracket database. Keep the original live system separate.

Run `npm run test:growth` for engine/permission tests. PostgreSQL integration runs when `GROWTH_TEST_DATABASE_URL` points to a fresh loopback-only `/padel_club_local` database with all standalone migrations applied. These integration tests insert fixtures; never point them at a populated user database. Run `npm run typecheck:growth -w padel-club-admin` and `npm run render:build` for the new UI. The repository-wide admin typecheck still has pre-existing errors in unrelated mappers/mock data/pages; the new growth page typecheck is separate and strict.

For Lovable: implement the customer screens from the earlier prompt against **this** implemented contract, check `/capabilities`, preserve Tap test source, and explicitly handle unsupported payment/checkout features. Use the existing customer authentication session and a single API client. Rebuild the APK after integrating.


## Player levels and visual draws (30 December 2026)

The additive `20261230160000_tournament_levels` migration creates club-scoped skill assessments. Existing players remain unrated; existing categories remain open. No passwords or external ratings are changed. Assessments use a club 0–7 scale, up to two decimal places, independent of Playtomic. The descriptive admin bands are a club guide, not an official federation ranking. Scores do not automatically change a player's assessment.

- Staff `GET /api/admin/v1/tournaments/options`: each customer now includes `playerLevel: { level: number|null, version, assessedAt, scale }`.
- Staff `PUT /api/admin/v1/tournaments/players/{userId}/level`: `{ "level": 3.25, "version": 0, "reason": "Coach assessment" }`. Version 0 is required for the first assessment; subsequent edits use the returned version. Null marks the player unrated. Requires tournament section access, same-club MEMBER/GUEST account, and an audit reason. Assessments update open registration snapshots only; generated draws retain their snapshot.
- Customer `GET /api/mobile/v1/me/padel-level`: authenticated own assessment only, `{ data: { level, version, assessedAt, scale: {id:"CLUB_0_7",min:0,max:7,source:"CLUB_ASSESSED",description} } }`. No customer write route.
- Category create/update accepts nullable `minLevel` and `maxLevel`, each 0–7. Both empty means open. When either bound is set, both players must be assessed and inside the permitted inclusive range. This is checked on entry and again before drawing. Playing structure and eligibility still lock after the first entry; fees can be edited prospectively and prizes can be extended as documented below. Mobile list/detail includes these bounds.
- Published public draw entries add nullable `teamLevel` (mean of the two snapshot levels); they do not expose player IDs or private assessment notes.

`POST /api/admin/v1/tournaments/categories/{categoryId}/draw` retains `version`, optional `preview` and `random`, and now accepts `mode`:

| Mode | Input and behavior |
| --- | --- |
| `RANDOM` (default) | Existing consecutive staff seeds first; remaining teams shuffled unless legacy `random:false` is supplied. |
| `LEVEL` | Both players in every confirmed pair must be assessed. Explicit consecutive staff seeds stay first; the remaining pairs are ranked by average level, highest first. Knockout seeding spreads strong pairs across the bracket; groups use the existing snake allocation. |
| `MANUAL`, knockout | `slots: [entryId, entryId, entryId, null, ...]`, first round in match order (A then B). Array length is the next power of two; null is a bye. Every confirmed team must occur once. Two byes cannot share a first-round match. Manual placement overrides seed protection. |
| `MANUAL`, groups + knockout | `groups: {"Group A":[entryIds],"Group B":[entryIds],...}`. Every configured group must exist and every confirmed team must occur once. Each group requires at least two teams and enough for its qualifier count. Fixtures within the chosen groups remain a complete round robin. Knockout qualifiers follow the existing automatic qualification logic. |
| `MANUAL`, round robin | `slots: [entryIds]`, no nulls, each confirmed team once. Sets rotation order and first-round opponents while retaining every required league pairing. |

All generation produces an unpublished draft. Use the manual draw editor to change an unplayed draft or published draw. Approved results are protected; qualifier knockout can be edited separately while retaining group results. Generation validates membership inside the club transaction and audits the chosen mode, placements and level snapshots. The admin graph renders actual `nextMatchId` / `nextSlot` links, scores, byes, winner state, zoom, team highlighting, list view and a printable match list. It never generates a second bracket in the browser.

Level reference researched: [Playtomic's published 0–7 scale](https://playerhelp.playtomic.com/hc/en-gb/articles/19831827459345-The-Playtomic-Levels-ups-downs). This application does not use the Playtomic ranking algorithm or synchronize its ratings.


## Creation options, split fees and placement prizes (30 December 2026)

This section extends the earlier 0–7-only and doubles-only contract. The initial admin creation form now includes event details plus the first category, submitted atomically as `initialCategory` in `POST /api/admin/v1/tournaments`. Existing category creation/edit endpoints accept the same category fields; playing structure/eligibility lock after entries; edited fees apply to future entries, and prizes remain editable until publication with add-only extensions afterward. More categories can be added later.

### Category fields

- `playType`: `SINGLES` or `DOUBLES` (default). Singles has exactly one registered customer, doubles two.
- `format`: `KNOCKOUT`, `ROUND_ROBIN` or `GROUP_KNOCKOUT` for either play type.
- `entryMode`: `FREE`, `BHD`, `POINTS` or `MIXED`. Always send `entryFeeFils` and `entryPoints` as integers. Free requires both zero; BHD requires money only; points requires points only; mixed requires both positive. Amounts are **totals per entry**, not amounts per player.
- New doubles fees split evenly into separate player shares. Indivisible fils/points go to the captain: BHD 1.001 plus 201 points gives the captain 501 fils/101 points and the partner 500 fils/100 points. A singles player pays the entire fee. No player pays another player's points share.
- `allowedLevelCodes`: array of club grades from `D, D+, C-, C, C+, B-, B, B+, A-, A, A+, S`. Every player must hold an allowed assessment. Alternatively use existing `minLevel`/`maxLevel`; do not combine letter eligibility with numeric bounds. Empty codes and null numeric bounds mean open.
- Staff assessments add nullable `levelCode`; numeric `level` remains independent. Omitted assessment fields retain their existing value. `GET /me/padel-level` returns both plus `letterScale`. S is a club-defined elite label, not a universal international ranking. Sources: [World Padel Academy divisions](https://worldpadelacademy.com/academy/adult-academy/) and [another organiser's differing ladder](https://kontracamps.com/padel/padel-skill-levels/). No numeric/letter conversion is implied.
- Level seeding uses one common assessment scale across all entries. Letter seeding uses the club order listed above, with higher entries seeded first; doubles strength is the average of the two ordinal positions. If a letter eligibility policy is selected, letter strength is used. Open categories prefer numeric ratings when everyone has one, otherwise require all players to have letter grades.

### Fee settlement and passes

Own entry responses now include `pointsCost`, `pointsPaid`, `pointsRefunded`, `cashPaidFils`, `paymentSplit` and `payments:[{id,userId,amountFils,pointsCost,cashPaidFils,pointsPaid,pointsRefunded,paymentReference}]`. The entry-level amounts are totals; the payment rows are each player's shares. Waitlisted entries must not request payment. Partners must accept and eligibility be approved before payments.

Customer `POST /tournament-entries/{entryId}/pay-points` with `{ "acceptedPointsPayment": true }` uses the authenticated customer's own share. It requires an active loyalty account/card and enough points; balance, journal and entry state commit in one club transaction. Retries do not charge twice. Entry fee spending does not reduce tier qualification. Only confirmed entries enter draws.

Staff `POST /api/admin/v1/tournaments/entries/{entryId}/actions`:
- `CASH_RECEIVED`, `payerUserId`, receipt `reference`, `reason`: records exactly that player's outstanding cash share. It cannot settle points. For doubles select a payer explicitly.
- `PAY_POINTS`, `payerUserId`, `pointsConsentRecorded:true`, `reason`: records the selected player's authorization and deducts their own share. No cross-player funding.
- `WAIVE`, `reason`: fee waiver before any payment. Sets FREE_PASS. If any component is already paid, withdraw/refund and re-register rather than disguising received payments as a waiver.

Staff registration adds `entryType:REGULAR|HONORARY|FREE_PASS` and `waiverReason`. Non-regular entries require an audited reason and waive both fee components. They occupy normal capacity, obey eligibility/consent/approval requirements and compete normally; they do not automatically receive byes. Customers cannot self-issue passes.

Withdrawal, hold expiry and event cancellation return each paid points share once to its original payer. Received BHD remains due for an external staff-recorded refund. Historical entries retain `paymentSplit:LEGACY_CAPTAIN` and their original whole-entry captain payer; the upgrade does not reinterpret existing receipts as split payments.

### Structured prizes

Category `prizeDefinitions` accepts up to 20 definitions:
`{ key?:UUID, position, type, title, quantity, allocation, valueFils, points, minutes, terms }`.
- Types: `RACKET`, `BALLS`, `COURT_TIME`, `CASH`, `POINTS`.
- Quantity multiplies the item/value/points/minutes. `allocation:PER_PLAYER` awards that amount to each winner; `PER_ENTRY` awards it once to the winning entry. Per-entry points divide across players, with the remainder assigned to the captain.
- Knockout formats support positions 1/2; round robin supports league placements. Several prize types may share a position. Keys are assigned by the server when omitted.
- `CASH` requires positive `valueFils`, `POINTS` positive `points`, and `COURT_TIME` positive `minutes`. Non-applicable values are ignored by fulfilment; the UI sends zero for them.
- Winner publication creates an immutable award snapshot for each eligible placing. Points prizes credit active enrolled recipients once when loyalty is enabled; otherwise the award stays PENDING for staff to retry after enrollment/activation. Prize points do not qualify for membership tiers. Optional campaign bonuses are additional, independent awards.
- Physical, BHD and court prizes stay PENDING. Staff `POST /api/admin/v1/tournaments/prizes/{awardId}/fulfill` uses `{action:"FULFILL",categoryVersion,reason,reference}`. Handover/payout references are mandatory; this route records fulfilment and does not transfer money or update equipment stock.
- Court-time fulfilment requires comma/whitespace-separated actual booking IDs belonging to winning recipients, in the same club, confirmed/completed and covering the awarded minutes. Availability, zeroing/discounting the booking and any refunds are handled through the normal club booking/payment process. The prize action does not bypass conflicts or create a free booking automatically.
- Corrected results or cancelled events reverse points prizes with journal entries. Unfulfilled prizes become REVOKED; handed-over physical/cash/court prizes become RECOVERY_REQUIRED. Staff record actual recovery with the same route and `{action:"RECOVER",categoryVersion,reason,reference}`, moving to RECOVERED. This does not pretend to recover cash/items automatically.
- Customer `GET /me/tournament-prizes` returns own snapshots/statuses without staff reasons, payout references or fulfiller IDs. Public event detail contains prize definitions; public placements stay hidden until winner publication, and private award records are excluded.

Capabilities add `singles`, `letterLevels`, `splitEntryPayments`, `tournamentPointsPayment` and `structuredPrizes`. Existing `tapSettlement:false`, `loyaltyCheckoutDiscount:false` and `push:false` remain accurate.


## Tournament editing, manual draw updates and direct court rewards (31 December 2026)

### Editing an existing tournament

The admin Edit tournament form now includes the selected category, fees and prizes. `PUT /api/admin/v1/tournaments/{eventId}` accepts the existing event fields plus `categoryUpdate:{id,data:<full category fields including its version>}`. Metadata and category edits are one transaction. Additional categories may still be created separately. An event without a category can supply `initialCategory` when edited.

- Fees (`entryMode`, `entryFeeFils`, `entryPoints`) apply to **future registrations**. Existing per-player fee shares, charges, waivers and receipts are never silently rewritten or refunded. Use the entry's audited payment/waiver/refund actions for existing registrations.
- Playing type, format, capacity, eligibility, scoring, rest and registration controls remain locked after entries. These fields are disabled in the edit form; fees and prizes remain available. Published draw event dates/rules remain locked.
- Before winners are published, prize definitions can be edited. After publication, existing definitions cannot be changed or removed, but new prizes can be added. Each added prize issues one new award snapshot to the already published placing. Eligible points prizes can be credited immediately; existing awards are not reissued.

### Editing a generated draw

Staff `PUT /api/admin/v1/tournaments/categories/{categoryId}/draw`:
`{version,reason,scope:"ALL"|"KNOCKOUT",slots?:[entryIds/null],groups?:{"Group A":[entryIds],...}}`.

The manual placement rules match the existing generator. Every eligible entry must occur once. Draft and published draws can be edited while the affected stage has no approved played results. Automatic byes do not count as played results. A past scheduled match must be cleared before editing. Saving replaces pairings and clears court schedules in the affected stage, records old pairings/schedules and the reason, and notifies affected players for a published draw.

For groups + knockout, `scope:KNOCKOUT` edits only actual qualifiers and preserves completed group matches, standings and other stages. UI selects that scope when qualifier matches exist. Approved results must be officially reopened before their affected pairings can change; published winners prevent draw edits. There is no silent deletion of played results.

### Demonstration examples

Staff `POST /api/admin/v1/tournaments/demo-examples` creates:
1. **Demo: Start Now Doubles** — four fictional pairs, free confirmed entry, published unplayed knockout draw, event dates starting now.
2. **Demo: Finished Championship** — four fictional pairs, approved results, champion/runner-up and published prizes.
3. Three labelled demo loyalty rewards, including a bookable court-time reward.

The admin **Demo examples** button calls this route. The existing `SEED_DEMO_TOURNAMENTS=true` Render startup path also prepares the examples once after deployment. Separate completion/lease metadata and a durable audit marker prevent repeat runs from overwriting admin edits or duplicating completed examples. No passwords, existing customer balances, loyalty enablement or booking-open policies are changed. Demo accounts are fictional with no password. Demo rewards have configurable example points prices; review them before customer rollout.

### Buy court time using loyalty points

Loyalty rewards add:
- `courtBookingEnabled:boolean` (default false preserves old voucher behaviour).
- `courtMinutes`: direct booking supports 60, 90, 120, 150 or 180 minutes, subject to the selected court's actual duration rules.
- `courtIds:string[]`: eligible active courts in this club; empty means all active courts.

Staff can use **Loyalty & Rewards → Rewards → Add court-time reward** to configure duration, price in points, eligible courts, stock, limits, dates and terms. The points price is fixed per reward redemption, not inferred from the monetary reference value or the programme's intended checkout-discount percentage. Existing non-bookable vouchers retain their staff fulfilment journey.

Customer flow:
1. `GET /loyalty/rewards` — choose a published reward with `courtBookingEnabled:true`.
2. Use the existing `/bookings/window-options` customer API with the reward duration to select an available court/time. Keep the API's returned ISO timestamps; do not reconstruct availability in a separate database.
3. `POST /loyalty/rewards/{rewardId}/book-court`, customer Bearer token and unique `X-Idempotency-Key`:
   `{courtId,startTime:<ISO>,rewardVersion,acceptedPointsCost:<shown price>,acceptedTerms:true}`.
4. Response `{data:redemption}` has `status:BOOKED`, `bookingId`, points cost and snapshot fields `courtName`, `courtMinutes`, `startTime`, `endTime`, `bookingId`.
5. Refresh `/loyalty/me`, `/loyalty/me/redemptions` and ordinary bookings. The actual confirmed booking is visible in the existing admin bookings section and blocks other bookings/tournament reservations.

Availability, complete duration coverage, rate-band restrictions, court scope, active account/card, balance, stock, member limit, booking-open policy, lead time, guest checks and active booking limits are validated server-side. Cost acceptance and reward version prevent stale prices. A race or validation failure rolls back both the reservation and points debit. Retries with the same key/body return the same booking; a changed body/key conflict is rejected.

These bookings have zero BHD due and a ledger-funded redemption; they do not initiate Tap, charge a card, allow add-ons or produce additional booking/referral earning. Use the direct `/book-court` endpoint for immediate slot selection. To buy an unused voucher first, use `/redeem` with explicit price/version/terms acceptance as documented below. Do not route its points price through an online payment gateway.

Cancellations follow the existing club-managed booking policy. Staff can cancel through the booking screen or the loyalty redemption action; booking release, returned points and restored reward stock are committed once, with audit/notification records. A completed booking cannot be refunded as unused court time. Ordinary patch/reschedule/delete/payment-intent routes cannot silently change, delete or recharge a points booking. Contact the club to cancel, then choose a new available slot when a different time is needed.

`GET /capabilities` adds `courtTimeBooking:true`. Existing `tapSettlement:false`, `loyaltyCheckoutDiscount:false` (general checkout discounts) and `push:false` remain unchanged. Shared in-app notifications are created for the customer/admin booking journey.


### Purchase a court-time voucher and book later — 31 December 2026

`GET /capabilities` adds `courtVoucherBooking:true`. Immediate points booking remains supported. No Tap changes are needed.

1. Select a published COURT_TIME reward with `courtBookingEnabled:true`.
2. `POST /loyalty/rewards/{rewardId}/redeem`, customer Bearer token and unique `X-Idempotency-Key`, body `{rewardVersion,acceptedPointsCost,acceptedTerms:true}`. The existing ordinary desk-reward route still accepts an empty body. For bookable court rewards, missing acceptance returns 400; a stale version/price returns 409.
3. Purchase deducts points/stock once and returns an **ISSUED** redemption. Its snapshot fixes `courtBookingEnabled:true`, `courtMinutes`, `courtIds`, `validityDays`, title, terms and value. Its original `expiresAt` is retained. No court is reserved yet. An exact purchase retry returns the same redemption, including after it is later booked or cancelled.
4. `GET /loyalty/me/redemptions` powers **My rewards**. Use an owned, ISSUED, unexpired redemption with a valid bookable court snapshot. Old desk vouchers lack this entitlement and continue through club fulfilment; no automatic conversion or guessed duration is performed.
5. Use ordinary booking window-options with the purchased duration and eligible courts. A session must end before the purchased voucher expiry. Preserve exact returned ISO timestamps.
6. `POST /loyalty/me/redemptions/{redemptionId}/book-court`, Bearer token and a **new** unique `X-Idempotency-Key`, body `{courtId,startTime:<ISO>,acceptedTerms:true}`. No points price appears in this request; there is no second deduction or stock decrement. Returns `{data:redemption}` with `status:BOOKED`, `bookingId`, `usedAt` and snapshot court/time details. The real booking appears in existing customer/admin bookings.

Slot selection and voucher consumption commit in one club transaction. An exact key/body retry returns the same booking/redemption; changing the body, using the key on another voucher in the same account, or trying a used/cancelled voucher with a new key is rejected. A failed availability/policy request leaves the voucher ISSUED. Other customers and clubs cannot use it. Suspended account/card, expiry, current booking policies, active courts and court-scope/duration restrictions remain enforced.

Purchased entitlements use the snapshot, so later catalogue price/duration/court edits, zero stock, unpublished reward or disabled programme do not erase already purchased rights. Programme disablement prevents new purchases; it does not itself revoke valid unused vouchers. Current booking policies and card/account suspension still apply. Regular staff FULFILL cannot silently consume an online court voucher; the customer must select a slot. Staff can cancel it under the club's existing policy.

Cancellation of an unused voucher returns points through the existing audited cancellation action. Cancellation after booking uses the same atomic slot-release/points-return path as direct points bookings, once. Completed sessions cannot be refunded as unused time. A cancelled/refunded voucher remains history; it is not reactivated. Do not use normal booking creation, payment intent or Tap after this endpoint succeeds.

The additive `20261231130000_voucher_court_booking` migration adds separate nullable booking idempotency fields and an account-scoped unique index. Original purchase `requestKey`/`requestHash`, existing bookings, balances and old voucher snapshots are preserved.

Customer redesign and adapter instructions: [LOVABLE_MOBILE_REDESIGN_AND_VOUCHERS.md](LOVABLE_MOBILE_REDESIGN_AND_VOUCHERS.md).
