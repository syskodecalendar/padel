# Lovable prompt: show tournaments and feedback in the customer app

Paste the block below into Lovable. It replaces the earlier instruction in
`LOVABLE_INTEGRATION_PROMPT.md` to leave tournaments on their old backend.

```text
Connect the customer app's Tournaments section to our Padel API. Keep the current
visual design. Replace the old tournament data source (/api/public/tournaments and any
mock or Supabase tournament data) with this API. Do not hard-code any tournaments or
teams, and do not delete the old tables.

Base URL: https://padel-club-api-nero.onrender.com/api/mobile/v1
Successful reads return { data: ... }. Errors return { code, error, requestId }.
The server can take about a minute to wake up, so show a loading state, allow at least
90 seconds before timing out, and offer a Retry button.

1. TOURNAMENT LIST (no login needed)
GET /tournaments?limit=30 -> { data: [event], meta: { nextCursor } }
event: id, title, description, venue, bannerUrl (may be null), startsAt, endsAt,
registrationOpensAt, registrationClosesAt, prizes, status, categories[].
Load more with ?cursor=<nextCursor> until nextCursor is null.
Show Upcoming and Past tabs based on endsAt. Dates are UTC: display them in Asia/Bahrain.

2. TOURNAMENT DETAILS (no login needed)
GET /tournaments/{eventId} -> { data: event }. Each category has: id, name, format
(KNOCKOUT, ROUND_ROBIN or GROUP_KNOCKOUT), status, capacity, entryFeeFils, confirmedTeams,
remainingPlaces, entries, matches, standings, placements.
- entries: [{ id, teamName, seed }]. This is empty until the club publishes the draw. Until
  then show "{confirmedTeams} teams registered, {remainingPlaces} places left".
- matches: teamAId and teamBId refer to entries[].id. Show stage, group, round, startsAt
  (may be null: "Time to be confirmed"), status, winnerId and score as set pairs such as
  [[6,4],[6,3]]. A null team means "To be decided"; outcome BYE means an automatic bye.
- standings: [{ group, rows: [{ position, teamName, played, wins, losses, tablePoints }] }].
- placements: [{ position, teamName }]. Show as winners. Empty until results are published.
- entryFeeFils: 1000 = BHD 1.000. Show 0 as "Free".
Use sections for Overview, Teams, Draw and matches, Standings, and Winners. Hide empty ones.

3. REGISTER A TEAM (login needed)
Use the customer's access token from this API: Authorization: Bearer <accessToken>.
A Supabase or Lovable token does not work here.
POST /tournaments/{eventId}/entries with a fresh UUID in the X-Idempotency-Key header:
{ "categoryId": "...", "teamName": "...", "partnerEmail": "...", "acceptedTerms": true }
The partner must already have an account. The team is confirmed after the partner accepts.
Only show Register while the category status is REGISTRATION and the current time is between
registrationOpensAt and registrationClosesAt. Show the API's error message if it fails.
GET /me/tournament-entries lists the customer's teams, including invitations where they are
partnerId. The partner answers with POST /tournament-invitations/{entryId}/respond and
{ "accept": true } or { "accept": false }.

4. FEEDBACK (login needed)
First GET /capabilities. Show feedback only if data.feedback is true.
POST /feedback with one of:
{ "type": "BOOKING", "bookingId": "...", "rating": 1-5, "message": "optional" }
{ "type": "TOURNAMENT", "eventId": "...", "rating": 1-5, "message": "optional" }
{ "type": "GENERAL", "message": "3 or more characters", "rating": 1-5 (optional) }
Offer booking feedback after the booking has ended, tournament feedback to players after the
event has ended, and general feedback at any time from the profile page.
GET /me/feedback lists what the customer already sent. Hide the rating prompt for those.
If the error code is FEEDBACK_EXISTS, say they have already rated it.

Do not add real push notifications, online tournament payments, admin logins or staff
actions to the app.

When finished, check that the Tournaments page shows the same published tournaments as
GET /tournaments, and that a finished one shows its matches and winners.
```

If the browser preview shows a CORS error, add the app's exact address to `FRONTEND_URL`
in Render (comma-separated, no trailing slash) and redeploy.


## Additional customer app changes: skill levels and visual bracket

Paste this follow-up into Lovable after the Render update has deployed:

```text
Add player levels and a visual tournament bracket to the customer app, using the same Render API and customer authentication as the existing integration.

Base URL: https://padel-club-api-nero.onrender.com/api/mobile/v1

PLAYER LEVEL
- GET /me/padel-level (Bearer token) returns {data:{level:number|null, version, assessedAt, scale:{id:"CLUB_0_7",min:0,max:7,source:"CLUB_ASSESSED",description}}}.
- Show "Club level 3.25" on Account and tournament registration, or "Unrated — contact the club for assessment". This is read-only. Do not add controls to edit a customer's level or call any admin endpoint.
- This is a club assessment, independent of Playtomic. Do not claim external verification or automatic rating changes after matches.
- Tournament categories include minLevel and maxLevel (nullable). Display the permitted range before registration. Null/null means open; one null means no bound on that side. Both captain and partner must meet a restricted category's range. The server checks both and returns PLAYER_LEVEL_REQUIRED or PLAYER_LEVEL_OUTSIDE_CATEGORY if they do not. Display the server error, without attempting to override it.

VISUAL BRACKET
- GET /tournaments/{eventId}/draw?categoryId={categoryId} returns {data:[{categoryId,name,entries,matches}]}.
- Published entries contain id, teamName, seed and teamLevel (nullable). Do not infer a rating from a team name or seed. The profile endpoint is the customer's current level; teamLevel is the draw's snapshot.
- Build a connected, read-only knockout bracket using only matches with stage KNOCKOUT. Sort by round and position; draw connectors using nextMatchId and nextSlot (A or B). A set of adjacent cards alone is not the connected bracket.
- Show clear round headings, team names, seed badges, team level, set scores, approved winners and the champion. Highlight the customer's team, and offer horizontal scrolling, zoom/fit, and a compact list on small screens. Keep the club's navy and gold styling with green winner highlights.
- Null future opponents are "To be determined" or "Winner of [feeder match]". Explicit outcome BYE is an automatic bye; do not invent match scores. Do not treat every null team as a bye.
- Round-robin tournaments use fixtures and standings, not a knockout tree. Groups + knockout shows group tables with provisional qualification positions, then the connected knockout once the server returns it. Keep standings driven by the API; do not locally choose winners or resolve ties.
- Empty draw arrays mean the draw has not been published. Show a waiting message, not mock teams. Published winners are available only from the existing winners endpoint / published placements.
- Automatic generation, level seeding, manual pairings, group assignment, scores and scheduling are ADMIN ONLY. The mobile customer app only displays the published draw and its updates.
- Refresh when returning to the tournament screen and support pull-to-refresh. Do not describe this as live push delivery; the existing API still reports push:false.
```


## Follow-up: singles/doubles, letter grades, split entry fees, prizes and free passes

This follow-up supersedes earlier doubles-only registration and whole-entry payment instructions. Paste it into Lovable after this update is merged and deployed:

```text
Update the CUSTOMER app to read the extended tournament contract from:
https://padel-club-api-nero.onrender.com/api/mobile/v1
Keep the existing club design and customer authentication. Never add admin controls or call /api/admin endpoints.

1. TOURNAMENT DISPLAY
Categories now expose playType (SINGLES/DOUBLES), format (KNOCKOUT/ROUND_ROBIN/GROUP_KNOCKOUT), entryMode (FREE/BHD/POINTS/MIXED), entryFeeFils, entryPoints, allowedLevelCodes, minLevel, maxLevel and prizeDefinitions.
Show separate badges for play type, competition format and allowed grades. Display singles as a club format. Preserve the visual connected bracket and group tables.
Fees are TOTALS PER ENTRY. Doubles players each pay their own half; do not charge the captain the whole team fee. Show the total and the customer's precise share from the returned entry payments array. Example: BHD 10 + 200 points per doubles entry means each player owes BHD 5 + 100 points. For odd fils/points, the captain has the extra unit. Singles pays the whole fee. Show FREE clearly.

2. REGISTRATION
POST /tournaments/{eventId}/entries with X-Idempotency-Key and {categoryId,teamName,acceptedTerms:true}; include partnerEmail only for DOUBLES. Do not request a partner for SINGLES. Each player must already have an account in this backend. Keep partner acceptance for doubles, staff eligibility approval, waitlist and expiry states.
Never send entryType:HONORARY/FREE_PASS or try to waive a fee. Staff create these entries. Display their entryType and paymentStatus:WAIVED as complimentary; they still compete normally.

3. MY PAYMENT SHARE
GET /me/tournament-entries now returns payments:[{userId,amountFils,pointsCost,cashPaidFils,pointsPaid,pointsRefunded,...}], plus entry totals. Match the customer's userId to their own row. Each player pays their own points share. Historical paymentSplit:LEGACY_CAPTAIN entries keep the existing original payer; do not split them again locally.
After acceptance/approval, offer "Pay my entry points" only when the customer's share owes points. Show the exact deduction and ask them to confirm. POST /tournament-entries/{entryId}/pay-points with {acceptedPointsPayment:true} and the customer Bearer token. The server chooses the payer and amount. Do not send a balance, paid flag, alternate payer or calculated fee.
Read the authoritative balance again from /loyalty/me after payment. Refresh the entry so the customer can see their own and partner settlement. Both players' BHD and points components must be complete before CONFIRMED. Handle insufficient points, suspended accounts, pending invitations, unapproved eligibility, expired holds and waitlists clearly. Never ask waitlisted customers to pay.
The BHD component is recorded by staff after actual receipt. The API still reports tapSettlement:false. Preserve existing Tap test code, but do not use a Tap redirect to mark tournament fees paid or submit another player's payment. Tell customers to contact/pay the club for the BHD share until a verified Tap settlement adapter is provided.
On withdrawal/cancellation/expiry, points are returned to the actual paying players; BHD refunds are handled by the club. Display returned points and pending cash-refund status.

4. LETTER GRADES
GET /me/padel-level now returns levelCode (D, D+, C-, C, C+, B-, B, B+, A-, A, A+, S), optional independent numeric level, and letterScale. Show the assigned letter grade on Account and registration. These are CLUB grades; do not label them an international certification or automatically map 0–7 to letters. S is a club-defined elite category. Staff assess them; the customer cannot edit them.
Show allowedLevelCodes on restricted tournaments. The server checks every player. An empty letter list with no numeric bounds means open. Display PLAYER_GRADE_OUTSIDE_CATEGORY, PLAYER_LEVEL_REQUIRED and PLAYER_LEVEL_OUTSIDE_CATEGORY errors clearly.

5. PRIZES
Render category.prizeDefinitions as customer-facing prize cards: champion/runner-up/league position, title, type, quantity, allocation and terms. Types are RACKET (bat), BALLS, COURT_TIME, CASH (BHD) and POINTS. Cash valueFils uses 1000 fils per BHD; court time is minutes; loyalty points are a separate unit.
PER_PLAYER means that amount/quantity for each winning player. PER_ENTRY means one shared team prize. Several prizes can apply to the same placing. A club can announce a racket plus points, for example.
GET /me/tournament-prizes returns my awards, snapshots and statuses. Show PENDING as awaiting club fulfilment, FULFILLED as issued/handed over, REVOKED as withdrawn after a correction, and RECOVERY_REQUIRED/RECOVERED as club follow-up statuses. POINTS prizes may stay pending until the winner enrolls in active loyalty. Refresh /loyalty/me after points prizes are issued.
Do not create prizes, choose winners, credit points, transfer prize money or reserve free court time locally. Show the club's published winners and award records. Court rewards need a normal staff-arranged booking; inventory/cash handover is handled by the club. Optional tournament campaign bonuses are separate from announced placement prizes.
Keep ordinary court booking, loyalty rewards and existing Tap tests intact. Check /capabilities and rebuild the APK after integrating.
```


## Follow-up: editable tournaments and booking court time directly with points

Paste this latest follow-up into Lovable after the Render update deploys:

```text
Extend the CUSTOMER app using our existing Render API:
https://padel-club-api-nero.onrender.com/api/mobile/v1
Keep the shared customer account, points ledger, bookings and existing design. Do not add admin editing/draw/demo-seeding controls to the customer app.

TOURNAMENT UPDATES
Admin can now edit future entry fees, add prizes, and manually change unplayed generated draws. Read the API again when opening or refreshing a tournament. Use the entry's own saved payments array for already-registered player fees; a changed category price does not reprice their existing entry.
Keep the connected bracket driven by actual nextMatchId/nextSlot links. Do not cache old match IDs forever: an edited unplayed stage can have new IDs and cleared schedules. Refresh opponents, dates and group/knockout stages. Preserve approved scores and display only server-published winners.
New prizes can be added after winners are published. Refresh the category prize cards, /me/tournament-prizes and /loyalty/me. Do not locally duplicate or calculate prize credits.
The two clearly labelled fictional examples "Demo: Start Now Doubles" and "Demo: Finished Championship" should appear through the ordinary tournament API once admin prepares them. Never hard-code their players, winners or fixtures.

LOYALTY REWARDS
GET /loyalty/rewards now returns courtBookingEnabled, courtMinutes and courtIds on each reward. For ordinary vouchers, keep the existing redemption flow. For a reward with courtBookingEnabled:true, offer "Book now with points" and "Get voucher for later". The latter requires the prepaid-voucher contract in LOVABLE_MOBILE_REDESIGN_AND_VOUCHERS.md.
Show its exact points price, duration, stock, per-member limit, availability dates and terms. An empty courtIds list means all active courts; otherwise show only the named eligible courts. Court-time prices are set by admin. Do not calculate them from BHD or the generic loyalty reference exchange rate.

CHOOSE AN AVAILABLE SLOT
Use the existing bookings/window-options API and its existing request/response shape to select an available date, start time, court and the reward's exact duration. Use returned ISO timestamps. Filter to reward.courtIds when non-empty. Respect normal booking-open/lead-time rules. Do not invent slots, book a longer duration, or write a separate booking to Supabase/Lovable.
Show a confirmation: "Book [court], [date/time Bahrain], [duration] for [points] points" and require the customer's agreement before deducting points.

BOOK USING POINTS
POST /loyalty/rewards/{rewardId}/book-court
Authorization: Bearer <customer token>
X-Idempotency-Key: <fresh UUID, reused only for exact retries>
Body: {courtId,startTime:<returned ISO>,rewardVersion:<reward.version>,acceptedPointsCost:<reward.pointsCost>,acceptedTerms:true}
The server sets the booking owner, duration and price. Do not send a balance, paid flag, alternative payer, cash amount, add-ons or an online-payment redirect result.
A successful {data:redemption} has status BOOKED, bookingId, pointsCost, and rewardSnapshot with courtName, courtMinutes, startTime, endTime and bookingId. Show the actual booking confirmation immediately, then refresh the loyalty balance, my redemptions and my bookings. Keep retrying an uncertain network result with the same key and body; do not generate a new key that could book twice.
The customer pays the reward points cost and zero BHD. Do not open Tap or create a second ordinary booking. A points-funded booking earns no additional booking/referral points.
Handle insufficient points, disabled loyalty, suspended cards, changed reward prices/versions, sold-out rewards, redemption limits, closed bookings, unavailable slots and duration/court restrictions. On a stale slot show Retry/choose another slot; do not show a success or subtract local points when the server rejects it.

MY BOOKINGS / REWARDS
Display BOOKED court redemptions as actual court bookings, with the booking reference and "Paid with loyalty points". Open the existing booking details using bookingId. Keep them visible in both customer bookings and the admin's shared bookings system.
For cancellations/time changes, follow the existing "contact the club" policy. Staff cancellation releases the slot and returns points exactly once; refresh the balance/status. Do not allow the ordinary reschedule or payment-intent flow for points bookings, and do not mark a BOOKED redemption expired solely because a voucher timer passed.
Keep existing non-bookable court vouchers and other gift rewards working through their current club-fulfilment flow. No Tap changes are required for this points-booking journey. Check capabilities.courtTimeBooking and rebuild the APK after implementing.
```


Follow-up: customer app redesign and My rewards vouchers

Use [LOVABLE_MOBILE_REDESIGN_AND_VOUCHERS.md](LOVABLE_MOBILE_REDESIGN_AND_VOUCHERS.md) as the latest customer-facing design and prepaid-voucher integration brief. It covers the uploaded APK v1.2.0, Home/Book/Tournaments/Rewards/Profile layouts, existing `/api/public/club/...` adapters, new purchase/use endpoints, single points charging, owned voucher eligibility, actual court availability and the APK acceptance checks. Require `capabilities.courtVoucherBooking:true` before enabling purchase-now/use-later. Existing immediate points booking remains available.
