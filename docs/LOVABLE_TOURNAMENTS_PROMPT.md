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
