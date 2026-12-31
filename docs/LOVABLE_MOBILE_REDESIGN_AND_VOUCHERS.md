# Lovable implementation brief: customer app redesign and prepaid court vouchers

## Scope and APK evidence

Reviewed the supplied `Padel Tour Club (1).apk` statically: embedded Expo configuration reports version **1.2.0**, package `app.padelcourtclub.vnq52m`. Its bundle includes customer booking, tournaments, loyalty/rewards and voucher screens with `/api/public/club/...` adapter routes. It contains the message “A court still has to be free and booked as usual; the voucher doesn't change a booking's price in the app.” It does not contain the new `courtBookingEnabled` or `book-court` contract strings. This identifies a missing integration flow; it is not an on-device visual or network test. The APK was not run on a phone/emulator. Existing earlier APK analysis is not a visual review of this build.

The Render repository supplies the shared admin/backend. Lovable owns the customer application source and must rebuild the APK after implementing this brief. Do not modify the original live site/database. Confirm the Render review PR has deployed before enabling prepaid voucher booking.

## Paste this message into Lovable

Redesign the Padel Tour Club CUSTOMER app with a consistent, polished sports-club design, and integrate prepaid court vouchers purchased with loyalty points. Keep customer bookings, tournament entries, points and vouchers connected to the existing Render backend. Preserve the working cash/Tap test booking journey. Implement actual customer screens and API calls, not local mock balances or decorative buttons.

### Visual direction

- Retain the club logo and identity. Use deep navy `#10263D`, warm yellow `#F2C400`, off-white `#F6F8FA`, white cards, dark slate body text and restrained green for confirmed/available states.
- Use a bright, spacious layout with one consistent font family, a clear 24–28px page title, 16px body text, readable secondary text, 16px card corners and 20px page gutters. Use yellow for the primary action with dark text; avoid yellow body text on white. Keep controls at least 44px high and support font scaling.
- Make imagery purposeful: real club/court photos where available, modest court diagrams otherwise. Never fabricate real player photos, winners, availability or reward balances. Avoid oversized decorative banners and repeated cards showing the same information.
- Bottom navigation: **Home, Book, Tournaments, Rewards, Profile**. Highlight the active destination clearly. Keep top-level navigation stable. Put My bookings in Home and Profile with a prominent upcoming-booking card.
- Design Android safe areas and keyboard behaviour properly. Prevent text overlap and horizontal clipping at 360px width. Show skeletons while loading, useful empty states and recoverable errors. Keep all prices in BHD with three decimal places; show points separately. Display user-facing event/booking times in Asia/Bahrain using the exact API timestamps.

### Home

Show a compact greeting and notification bell, a strong **Book a court** action, the next confirmed booking, a small loyalty balance/tier card and the next relevant tournament. Show a clear View all link per section. Do not fill the screen with inactive promotions. The upcoming booking card shows court, day, time range, duration and confirmed/payment status.

### Booking

Use a clear sequence: **Date & duration → Court & time → Review → Confirmation**. Show available start times as selectable chips, with unavailable states visibly distinct. Keep the selected date/duration visible. The review screen shows court, date, start/end, duration and funding method, followed by a single confirmation button.

Offer **Use a reward voucher** where an eligible purchased court-time voucher can cover the entire selected session. Opening this picker must show actual owned, unexpired, unused eligible vouchers and their duration/court restrictions. A voucher covering 60 minutes cannot pay for a 90-minute session; offer to change duration or remove it. Do not silently turn an equipment reward, general monetary voucher or old desk-only voucher into free court time.

For a valid prepaid court-time voucher, show “Paid with [voucher title]”, “0 additional points” and “BHD 0.000 due”. Exclude add-ons from this voucher-funded journey. Keep Tap/card/ordinary booking creation out of this path. If the chosen slot is no longer available, retain the voucher and let the customer select another slot. Successful booking shows the real backend booking reference and appears in My bookings and admin Bookings.

### Rewards

Use one Rewards destination with tabs **My card, Earn & redeem, My rewards, Activity**.

- My card: a navy membership card with club identity, member name, tier, points balance and the backend-generated identification QR. Show tier progress without implying that spending reduces tier qualification. Never put auth tokens in the QR.
- Earn & redeem: cards showing reward title, illustration/type, points cost, duration for court rewards, availability and expiry terms. Provide a confirmation sheet before any points spend.
- For a bookable COURT_TIME reward, offer **Book now with points** and **Get voucher for later**. The first chooses a slot and spends points atomically; the second spends points once and saves the unused voucher in My rewards.
- My rewards: **Available, Booked/used, Expired** filters. An available court voucher shows its title, minutes, eligible courts, code, points already paid, expiry and a prominent **Use voucher** button. Add helper text: “Choose an available court and time. No additional points are charged.” Never imply that buying a voucher reserves a court.
- Use voucher opens the booking selector with duration and eligible courts taken from the purchased voucher snapshot. The review screen clearly identifies the voucher. After success, move it to Booked/used, show its booking reference and hide Use voucher.
- An unsuccessful request must not mark the voucher used locally. A cancelled/refunded voucher cannot be reused; a confirmed BOOKED redemption must not be shown expired merely because the original voucher expiry passed.
- Physical rewards and desk-only vouchers keep their collection/code instructions. Show “Contact club” for legacy court vouchers lacking an online duration/eligibility entitlement.
- Activity shows real points transactions with a readable reason, date and signed amount. Refresh card balance, rewards, redemptions, bookings and notifications after successful changes.

### Tournaments

Use cards with name, date, singles/doubles, level eligibility, format, entry fee in points/BHD, prize preview and registration status. Detail tabs: **Overview, Enter/My entry, Draw, Matches, Standings, Results** as applicable. Make knockout charts horizontally pannable with a clear round selector; use actual round-robin/group tables for those formats. Highlight the customer's pair and next match. Explain each doubles player's own fee share. Update pairings after an admin draw edit; never retain stale match IDs or invent winners. Prize icons distinguish racket, balls, court time, cash and points. Keep player grades supplied by admin; do not claim club letter grades are a universal international ranking.

### Profile and notifications

Keep profile, My bookings, tournament entries, level, notification inbox and account settings customer-facing. Do not add admin management controls. Keep the real shared in-app inbox; do not advertise background native push until a device-token/provider integration and backend capability exist. Provide a visible booking/reward deep link from relevant inbox messages.

### API integration — implement the following exactly

Backend base is `https://padel-club-api-nero.onrender.com/api/mobile/v1`. The app currently has `/api/public/club/...` adapter endpoints: update those adapters or call the mobile contract through the existing secure auth integration. Do not prepend `/api/public/club` to the Render URL. Keep all authorization checks and data mutations on the shared backend. Never ship staff tokens, database credentials or a service-role key in the APK. Do not create parallel Lovable tables for balances, vouchers or bookings.

1. `GET /capabilities`: prepaid-voucher booking requires `courtVoucherBooking:true`. Direct points booking uses `courtTimeBooking:true`. If the deployed server lacks the capability, show an honest unavailable/contact-club state; do not fake success.
2. `GET /loyalty/rewards` returns bookable rewards with `courtBookingEnabled:true`, `type:COURT_TIME`, `courtMinutes`, `courtIds`, `pointsCost`, `version`, dates, terms, stock and limits. `courtIds:[]` means all active courts in the club, subject to availability.
3. **Purchase now, use later:** customer Bearer token, new stable `X-Idempotency-Key`; `POST /loyalty/rewards/{rewardId}/redeem` with `{rewardVersion,acceptedPointsCost,acceptedTerms:true}`. Review the price/terms first. The backend deducts points and stock exactly once and returns `{data:redemption}` with `status:ISSUED` and a purchased entitlement in `rewardSnapshot`. Keep the same key/body for retries of the same purchase. A newly intended purchase needs a new key. Existing ordinary desk reward redemption stays unchanged.
4. `GET /loyalty/me/redemptions` supplies My rewards. Show Use voucher only for owned rows with `status:ISSUED`, future `expiresAt`, `rewardSnapshot.type:COURT_TIME`, `rewardSnapshot.courtBookingEnabled:true`, valid `courtMinutes` and `courtIds`. Follow pagination. Treat the server as authoritative.
5. Fetch actual availability from the existing `/bookings/window-options` route using the purchased `courtMinutes`, and filter to purchased eligible courts. Preserve its returned ISO timestamps. Allow only sessions ending before the voucher's original `expiresAt`.
6. **Use a prepaid voucher:** customer Bearer token and a NEW stable `X-Idempotency-Key`; `POST /loyalty/me/redemptions/{redemptionId}/book-court` with `{courtId,startTime:<ISO>,acceptedTerms:true}`. Send the redemption ID, not a typed public code. There is no points price or cash charge in this body: the points were already paid. The response is `{data:redemption}` with `status:BOOKED`, `bookingId` and snapshot court/time details. Do not call ordinary create-booking, redeem again or Tap afterward. Reuse the same key/body on uncertain network retry and reconcile against My rewards/My bookings.
7. **Optional immediate booking:** existing `POST /loyalty/rewards/{rewardId}/book-court` with `{courtId,startTime,rewardVersion,acceptedPointsCost,acceptedTerms:true}` is still supported. It creates a booking and spends points together. Keep it distinct from spending an already purchased voucher.
8. Show precise server errors: stale reward version/price → refresh and ask customer to review; unavailable slot → choose another; expired/used/cancelled voucher → refresh My rewards; insufficient points → no purchase; suspended card → contact club. Never claim points were not spent after a network timeout until retry/reconciliation resolves it.
9. Existing purchased entitlements are honoured if the catalogue price/duration/courts, stock or programme enablement later changes. Always read the saved snapshot for a voucher, not today's catalogue. Current active card/account, club booking policies, active eligible courts and real availability still apply. No new reward stock or points deduction occurs when using a prepaid voucher.
10. Cancellation follows the existing contact-club policy. Staff cancellation of an unused or booked voucher returns its points once; booked cancellation releases the slot. The cancelled voucher remains history and cannot be reactivated or used again. A completed court session is not refunded as unused time. Display the refreshed server state.

### Acceptance checks before delivering a rebuilt APK

- Preview all five destinations at 360px and 430px widths, including long names and error/empty/loading states. Confirm readable text, tap targets, safe areas, back navigation and no clipped booking or tournament chart content.
- Purchase a court voucher for an example 300 points: balance drops once; voucher appears Available; no court is reserved yet. Reopening/retrying does not double-charge.
- Select an eligible available slot and use that voucher: same points balance, one confirmed booking, voucher moves to Booked/used, and the booking appears in the shared admin. Different-device reuse must fail.
- Try an unavailable slot, wrong duration/court, expired voucher and another customer's voucher: no booking or extra points change. The unused eligible voucher remains available after a slot failure.
- Confirm catalogue edits do not change a purchased voucher's duration/court entitlement. Check staff cancellation returns points once and updates My rewards/My bookings after refresh.
- Ordinary cash/Tap test bookings, physical rewards, customer accounts and all three tournament formats still work.
- Rebuild and deliver a NEW APK; this brief does not modify the already uploaded binary.
