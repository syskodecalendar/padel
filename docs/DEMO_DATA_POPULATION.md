# Populate the separate demo system

The owner/Super Admin can open **Dashboard → Demo data**, type `POPULATE DEMO` and submit. After completion, choose **Refresh dashboard**. The shared admin and mobile APIs read the resulting PostgreSQL records. This adds fictional data; it does not change the uploaded APK or bypass the app's customer authentication.

For automatic population at the next Render start, set **SEED_DEMO_SYSTEM=true** on the existing separate Render service. Keep its normal build/migrate/start commands. No new migration, password, gateway credential or database is required. The flag can be turned off after the run; completed runs are recorded and do not reinsert data on restart.

## Dataset

| Area | Added examples |
| --- | --- |
| Customers | 24 members and 6 verified guests, with fictional names and reserved `example.invalid` email addresses |
| Staff | 2 fictional limited staff records, one inactive; neither has a password |
| Bookings | Up to 120: three per day across available courts, 28 days of history, today and 11 future days; completed, confirmed, cancelled and no-show states |
| Payments | Mock confirmed, pending, failed and refunded records linked to the bookings; no real transaction is submitted |
| Invoices | Demo-labelled records for positive, confirmed payments; no tax invoice/PDF is fabricated |
| Loyalty | 24 cards/accounts, sample Bronze/Silver/Gold qualification, spendable balances, opening historical earnings, booking earnings, nonqualifying bonuses, an expiring lot, suspended card/account examples and redemption history |
| Rewards | 6 extra catalogue items: prepaid court time, balls, jersey, café, tournament entry and a desk voucher |
| Redemptions | 8 funded examples, including available, expired, fulfilled and a real voucher-funded booking when a suitable future slot is available |
| Campaigns | 6 draft triggers, disabled so they do not change new customer earning |
| Tournaments | Reuses the existing three tournament examples and two start-now/finished showcases; adds a singles round robin. This covers knockout, groups + knockout and round robin |
| Player levels | 24 numeric assessments and club letter grades |
| Equipment | A demo racket stock item and six complimentary add-ons/reservations, where sufficient bookings exist |
| Offers | 3 inactive draft promotions |
| Partner enquiries | 5 fictional examples in multiple handling states |
| Feedback | Up to 10 completed-booking reviews, including new/reviewed/resolved states |
| Notifications | Shared in-app customer/admin demo messages |
| Dashboard/reports | Daily booking/revenue projections refreshed from actual seeded bookings and mock payments |

Counts may be smaller when courts, supported durations or available templates are limited. Existing bookings, tournament reservations and maintenance blocks take precedence. The seed never changes court pricing or fills unavailable slots. It uses the inherited booking currency exponent/club-clock convention and preserves booked timestamps.

The opening loyalty balance is explicitly marked as a fictional import of paid-session activity before the displayed booking window. Booking earning uses the existing rate, tier multiplier and active historical multiplier campaigns; bonus points do not qualify. Reward spend reduces lots and the immutable ledger together. The voucher-funded booking has zero BHD due, an `RWD-` reference and no cash/gateway payment. Its normal staff cancellation path returns points once.

## Preservation and scope

- The function rejects database targets except **padel_club_staging** with APP_PROFILE=render-staging, or loopback **padel_club_local** with the test/local flag. It does not access the original live website/database.
- Existing users, password hashes, bookings, balances, court prices, programme rules/terms, enablement and admin edits are preserved. Demo customers and staff have no passwords or sessions; no reusable login credential is created.
- If no loyalty programme exists, the seed creates an enabled programme with clearly labelled example terms/rules. If a programme already exists, its enabled/disabled state is retained. An existing disabled programme must be deliberately enabled under **Loyalty & Rewards → Rules** before new customer redemption is allowed; seeded history remains visible meanwhile.
- Every new transaction/content item is clearly labelled Demo. No real gateway request, email/SMS, push delivery, prize-money transfer or customer account invitation is sent. No uploads or tax documents are invented. Existing website content/facilities and courts are retained.
- Core data is written atomically and recorded in an audit manifest. Subsequent tournament preparation and metric refresh resume after an interruption. A lease prevents overlapping population requests. A durable completion audit marker protects repeat runs even if club-settings metadata is later edited. There is no automatic wipe/reset endpoint.

## Admin API

Owner/Super Admin only, normal admin session/origin protection:

- `GET /api/admin/v1/demo/status` → `{data:{available:true,complete,result?}}`.
- `POST /api/admin/v1/demo/populate`, body `{confirm:"POPULATE DEMO"}` → `{data:{created,counts,message,programmeEnabled,createdAt,roundRobinId}}`.

A repeat returns `created:false` with the original result. Missing/wrong confirmation is 400; limited staff are denied. A failed run can be retried; the committed core is reused without restoring names/balances that an administrator edited.

If the dashboard control is absent, deploy this PR first and sign in as the owner. Creating this implementation in GitHub does not by itself populate a deployed database: the startup flag or authenticated dashboard action must run after deployment.
