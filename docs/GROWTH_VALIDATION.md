# Tournament and loyalty release validation

30 December 2026. Extends the isolated Render admin/API; the original live hosting and database were not accessed or changed.

## Implemented and checked

- New admin sections: Tournaments and Loyalty & Rewards, wired into routing, navigation and administrative page permissions.
- Persisted events/categories, partner-accepted fixed rosters, registration holds, approval, cash/waiver records, waitlists with explicit offer acceptance, seeding, unpublished/published draws, court scheduling, scores, correction safeguards and winner publication.
- Knockout, round robin and groups + knockout engines; explicit byes, tiebreak resolution and group-rematch avoidance for qualifiers.
- Enrollment, real identification QR/card, card replacement/suspension, immutable ledger, expiring earning lots, tier qualification, versioned programme rules, rewards/stock, vouchers, campaign triggers, referral earning, adjustments and compensating reversals.
- Customer-only routes read/write the same records. Their exact contract and unsupported capabilities are in [GROWTH_API.md](GROWTH_API.md).
- New append-only migrations in both isolated local and standalone migration histories. Existing user rows/passwords are not seeded/reset by this update.

## Results

| Check | Result |
| --- | --- |
| Focused unit/regression suite | 42 passed, 0 failed, 0 skipped |
| New PostgreSQL HTTP/service integration scenarios | 14 passed, 0 failed, 0 skipped |
| Existing slot-availability integration tests against the same scratch database and real templates | 3 passed, 0 failed, 0 skipped |
| `npm run typecheck:growth -w padel-club-admin` | Passed, strict TypeScript |
| `npm run render:build` | Passed, Prisma generation and Vite admin build |
| Migration parity / whitespace check | Passed |
| Existing admin credential hash preservation in integration fixtures | Passed |
| React runtime isolation | Built admin includes React 18.3.1 and no React 19.2.5 marker; Vite dedupes React/ReactDOM to admin dependencies |

The 42 focused tests include auth/session/CSRF behavior, owner/section permissions, mobile API allowlisting, admin static routing, staging configuration guards, booking-window calculations and eight tournament-engine/permission tests.

PostgreSQL scenarios exercise actual API middleware and database mutations: ownership boundaries, cross-club denial, partner consent, replay/mismatched idempotency keys, simultaneous final team places, pending paid entries, explicit waitlist offers, five-team knockout byes, winner visibility/reopening, odd-team round robin, group qualification, court/player/maintenance conflicts, simultaneous ordinary booking versus match scheduling, real QR output, duplicate earning, refund debt after spending, immutable history, reward-stock races, same-account overspending races, card replacement, activity-time rule versions, single expiry posting, signup/birthday/referral campaigns and reversal of participant/winner awards after reopening results.

Tests used fresh local PostgreSQL 17 scratch clusters. They did not use Render's database or any real production data. The focused regression command intentionally excludes database-dependent tests; the three slot tests were run with a seeded scratch database rather than reported as skipped when no fixtures exist.

## Limits

- Full admin-project typecheck still reports pre-existing issues in unrelated mappers, mock records and older pages. New growth files and their imported components pass the strict scoped configuration. The production build passes. No unrelated type errors were hidden with compiler suppression.
- Browser rendering, mobile-device operation, production load, Render cold starts and the customer's original database were not tested. The local browser could not launch under this execution environment's Unix socket restriction. No visual/device test pass is claimed.
- Vite retains the existing large-bundle warning. This is not a failed build.
- External Tap settlement, automatic points discounts at checkout, native push, wallet passes/NFC and the extended options listed in GROWTH_API.md are not implemented. Do not present a complete payment or app-store integration.
- The existing Lovable tournament/points database has not been migrated or erased.

## Deploying the review branch to the separate demo

1. Review and merge the pull request into the branch used by the existing Render demo service.
2. Keep the current build: `npm ci --include=dev && npm run render:build`.
3. Keep the current start: `npm run render:migrate && npm run render:start`. The added migration is applied before the new service starts.
4. Keep the separate `padel_club_staging` database and existing staging secrets. On the free instance keep `UPLOAD_ROOT_DIR=/tmp/padel-uploads`. No new loyalty secrets or admin password reset are required.
5. Open `/admin/tournaments` and `/admin/loyalty`. Existing owners gain these sections through permission decoding; limited staff need explicit section assignment.
6. Create event/categories and publish registration. Review programme terms/rules before enabling loyalty. Configure rewards/campaigns deliberately; example rates are not automatically activated.
7. Give Lovable GROWTH_API.md and rebuild its customer app against the implemented routes/capabilities. Confirm actual customer→admin and staff→customer updates after deployment.

The original live site is outside this deployment. Do not run the standalone seed/migration commands against its database.


### Visual bracket, club levels and manual draws — 30 December 2026

- Strict growth-page TypeScript check and Render production build passed.
- 16 focused unit/layout/render tests passed, including non-overlapping bracket cards and actual feeder links for 2–128 positions, manual knockout membership/byes, manual groups, full round-robin fixtures, level seeding and inclusive level validation.
- 19 real PostgreSQL HTTP integration scenarios and 3 court availability regression scenarios passed using a fresh loopback-only `padel_club_local` database. This includes the 4 new level/manual-draw scenarios plus existing tournament, loyalty, feedback and access-control coverage.
- New HTTP coverage: own read-only assessments; cross-club rejection; stale version rejection; zero level; invalid range; both-player eligibility at registration and draw; manual slot persistence and bye advancement; unpublished privacy; published draw lock; immutable draw level snapshots; manual group membership; level-seeded automatic group draw.
- Migration applied successfully to a fresh isolated database alongside all prior migrations. No original live or Render database was accessed for these tests.
- Browser visual review is not included in this automated validation. The graph geometry, rendered component markup, TypeScript and production bundle are checked separately.


### Creation options, split entry fees and placement prizes — 30 December 2026

- Added singles/doubles and all three competition formats to initial creation alongside fees, eligibility and prizes. Event plus first category are saved atomically.
- 20 focused unit/layout/render tests passed, including the initial creation selectors, fee policy validation, letter-grade seeding and exact per-player/per-entry prize allocation.
- 27 PostgreSQL HTTP integration scenarios plus 3 court availability regression scenarios passed in a fresh isolated loopback-only database. Eight new scenarios cover atomic creation; singles across all formats; independent letter grades; separate doubles player shares; payment authorization/idempotency; honorary/free-pass controls; points expiry/refunds and insufficient funds; prize publication/correction and manual fulfilment.
- The doubles payment test uses BHD 1.001 + 201 points: captain 501 fils/101 points, partner 500 fils/100 points. Concurrent retries deduct once; paying one share does not confirm the other player's share. Withdrawal returns points to their original payers and keeps received cash in REFUND_DUE for external refund recording.
- Prize tests cover delayed points payout after enrollment, no duplicate issue, no tier qualification from prize points, actual winner booking references for court prizes, physical/cash handover references, correction reversals and recovery statuses, plus customer-only prize projection.
- A separate populated-database migration check passed with pre-existing free/paid categories and a paid doubles entry. Original status, IDs, BHD receipt, captain payment policy and an admin password fixture remained unchanged. A compatibility regression also verifies pre-upgrade regular-entry idempotency hashes, including the demo bootstrap retry path. New tables/index names were checked against the generated Prisma schema. This used scratch data only.
- Strict growth-page TypeScript and Render production build passed. Browser visual review has not been performed; server-rendered component markup is covered. The inherited large-bundle warning remains.
- Deployment is through the existing Render demo/local profile and additive `20261230180000_tournament_options` migration. Existing entries retain LEGACY_CAPTAIN settlement; new entries split by player. BHD settlement and non-points prize fulfilment are recorded by staff; Tap tournament settlement, automatic prize-money transfers and automatic free-court booking remain outside this release.

### Tournament editing, demo examples and court-time rewards — 31 December 2026

- Edit tournament now saves metadata, selected category fees and prizes atomically. Playing structure stays locked after entry; fee changes apply to future registrations and preserve existing charges. Published prizes can be extended without rewriting existing award snapshots.
- Generated unplayed draws can be manually rearranged with an audit reason. Played results stay protected; qualifier knockout edits retain completed group results. Affected court schedules are released and published changes create in-app notifications.
- Added two explicitly fictional demo tournaments (ready-to-start doubles and finished championship) plus example loyalty catalogue rewards. Creation is resumable and repeat-safe, including after ordinary settings changes, and never resets existing users, passwords, programme enablement or balances.
- Direct court-time rewards create an actual confirmed booking and debit points in one transaction. Coverage includes exact slot/template availability, policy limits, reward price/version acceptance, stock and points races, idempotent retries, staff cancellation returning points once, ordinary booking mutation guards and prevention of earning points on points-funded court time.
- Final checks: 24 focused unit/layout/render tests, 36 PostgreSQL HTTP integration scenarios, 3 slot-availability regressions and 9 existing booking regressions passed: **72 passed, 0 failed, 0 skipped**. Strict scoped growth TypeScript and the Render production build passed. The inherited large-bundle warning remains.
- A populated-database upgrade check passed for additive `20261231100000_court_rewards`: existing vouchers, card, point balance, tournament entry/receipt and admin password fixture remained unchanged. Local and standalone migration files match. All database checks used isolated loopback-only scratch PostgreSQL, not Render or the original live system.
- Browser visual review and an installed Lovable APK have not been tested. Server-rendered forms and draw geometry are covered. Lovable must implement the updated choose-court/time flow from the API documentation; native push and Tap tournament settlement remain outside this change.
- Merge and deploy the review branch before using the new admin controls. The protected **Demo examples** action creates the examples in the separate demo database; existing startup seeding also runs it when `SEED_DEMO_TOURNAMENTS=true`. Customer points booking requires an enabled programme, an active card, sufficient points and open available court slots.


### Prepaid court vouchers and Lovable redesign brief — 31 December 2026

- Bookable court rewards now support purchase-first/use-later in addition to immediate points booking. Explicit price/version/terms acceptance creates an ISSUED voucher, debits points/stock once and preserves the purchased court duration/scope/validity. Using it later creates an actual court booking without a second points charge or stock decrement.
- Added account-scoped booking idempotency separate from the original purchase key. Ownership, active card/account, voucher status/expiry, whole-session expiry, current booking policies and real slot availability are enforced. Catalogue edits/unpublishing, zero stock and programme disablement do not erase purchased rights. Desk-only legacy vouchers retain their previous fulfilment path.
- Final checks: **79 passed, 0 failed, 0 skipped** — 25 focused unit/layout/render tests, 42 real PostgreSQL HTTP integration scenarios, 3 slot-availability regressions and 9 existing booking regressions. The six added HTTP scenarios cover purchase acceptance and retries; later booking after catalogue/programme changes; concurrent retry and slot competition; foreign/expired/legacy/suspended access; refunds and reuse prevention; booking policy and account-scoped key conflicts.
- Strict scoped growth TypeScript and the Render production build passed. The existing large-bundle warning remains. A separate populated-database upgrade passed for `20261231130000_voucher_court_booking`: original unused/booked vouchers, linked booking, purchase keys/hashes, card, point balance, tournament entry receipt and admin password fixture remained unchanged. Both migration copies match. All database checks used isolated loopback-only scratch PostgreSQL.
- The supplied APK was inspected statically and identifies itself as version 1.2.0. No on-device visual/runtime test or rebuilt customer APK is claimed. Its bundled desk-only court-voucher copy and absence of the new booking contract are documented in `LOVABLE_MOBILE_REDESIGN_AND_VOUCHERS.md`, alongside a full customer redesign and API-adapter implementation brief. Lovable must implement that source change and rebuild after the backend PR is merged/deployed.


### Full fictional demo population — 31 December 2026

- Added owner/Super Admin-only Dashboard → Demo data control and protected status/populate routes. Optional SEED_DEMO_SYSTEM=true runs the same resumable population at Render startup. No new schema migration or secret is needed.
- Creates 30 fictional customers, 2 limited staff without passwords, up to 120 bookings with coherent mock payments/invoices, 24 loyalty cards and levels, funded vouchers including a real points-funded booking, six catalogue rewards, draft campaigns/offers, equipment reservations, enquiries, feedback, in-app messages and daily report projections. Reuses all existing tournament examples and adds singles round robin. Details and exact scope are in DEMO_DATA_POPULATION.md.
- Final verification: **85 passed, 0 failed, 0 skipped** — 27 focused unit/layout/render tests, 44 PostgreSQL HTTP integration scenarios, 3 availability regressions, 9 existing booking regressions and 2 fresh-database population/recovery scenarios. Strict scoped growth TypeScript and the Render production build passed. The inherited large-bundle warning remains.
- Tests verify real template/price selection, booking/player conflicts, database target restrictions, owner/confirmation enforcement, coherent ledger/lot spending, zero BHD voucher booking, unchanged existing users/passwords/bookings/balances/rules/court prices and repeat safety after administrator edits. Recovery checks force a core rollback and a failure after core commit, resume without duplicating bookings, verify Bronze/Silver/Gold balances and preserve completion after settings metadata changes.
- Database tests ran only on fresh loopback scratch PostgreSQL. The deployed Render admin was inspected and currently requires sign-in; its database was not populated during this verification. Deploy the PR, then run the dashboard action or startup flag before claiming the deployed system has been populated. No original live system was accessed. The new dashboard control has automated build/type checks; no signed-in browser execution is claimed.
