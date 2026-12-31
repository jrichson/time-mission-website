# US ROLLER passive observation

The operator expanded the original Philadelphia pilot on December 17, 2026 to the seven US ROLLER venues below. The December 28 extension keeps the existing consent policy, database and seven venues. There is no assignment, variant, new conversion event, ad destination, ROLLER write or revenue decision. The existing US analytics default of granted is the approved policy basis for this pilot. It does not document an affirmative button click.

## Operation

The US route and isolated binding alone cannot open collection. One operator-approved row in phl_run supplies the start, end, purge deadline and stop flag. The operator must confirm the live US SHA and the US venue path check on the post-push callback in GTM tag 279 before opening the window. No other listener or workspace should be published. Check the release again after any other site deployment. Keep the old checkout behavior and never generate a test sale on production.

The first party browser key tm.phl.passive.dec26 contains a random visitor, proof and expiry. It is accessible to same-origin scripts. Never log, export or record that key. The receiver stores only a hash of the proof. A separate journey is generated per eligible page load. No cookie, URL, guest field, raw transaction reference or payment amount goes to the endpoint. The receiver validates origin, body shape, approval window and proof. A browser can still fabricate events. Do not rely on this feed as an order ledger.

An analytics denial or Global Privacy Control stops collection. The browser requests erasure, drops the proof on acknowledgment, retains a denial marker and retries incomplete erasure on return. Cleared browser storage or a lost device can prevent delivery. The server rejects further checks after the run. The client stops collecting at the approved deadline. It honors withdrawals through the purge deadline and removes its saved key on the next visit after that. The seven venues share one observation window. The one-time migration `scripts/optimization/remove-shared-limits.sql` removes the original 75,000 grant and 150,000 snapshot row ID limits. Fresh installs already omit them. Each visitor can still store at most 100 snapshots. Monitor database usage and write failures through expiry. Request volume and total storage can grow with traffic.

## Authorized restart after the interrupted release

Use the US deployment branch `codex/timemission-us-deployment` for releases. The first window started at 2026-12-16 01:39:04 UTC. A later deployment omitted the receiver. The interrupted period recorded 43 grants, 18 snapshots from 15 browsers, three handoffs and no receipts. Keep these figures separate from the restarted 14 days.

The restart retains the original approval and purge deadline. Use the live start and end from phl_run. Earlier snapshots remain subject to withdrawal and purge, and phl_review excludes them. Returning browsers can reuse an unexpired grant without extending it. Count only grants with granted_at >= starts as new enrollments. Do not count active grants as visits.

## Progress recording

Version 2 covers the navigation, sticky mobile bar, mobile menu, hero and final ticket links on /philadelphia. A click counts as a handoff only when the existing booking handler emits exactly one matching CHECKOUT_START for the Philadelphia ROLLER destination. No new GTM or ad event is emitted.

The browser sends a visit, a verified handoff, the first bound checkout frame and a receipt claim as each becomes available. Rejections are also sent. One journey has one current undisputed snapshot. On exit, the browser retries an unacknowledged update. An atomic D1 batch replaces only an earlier compatible version 2 snapshot. A delayed request cannot overwrite a later state. Terminal conflicts are quarantined. Count distinct journeys for disputes, which can have multiple rows. Check withdrawal and late conflicts again before reporting any match.

Keep version 1 (exit-only) and version 2 separate. Neither the run dates nor the purge deadline change. An absent snapshot remains unknown. A browser receipt requires an exact, unique ROLLER match and valid event order before counting a booking.

## Seven-venue expansion

Version 3 covers English and Spanish pages for Philadelphia, Mount Prospect, Manassas, Houston, Orland Park, Dallas and Nashville on www.timemission.com. The venue comes from the explicit route, never a query, cookie or referrer. The pilot includes location-prefixed shared pages and venue-specific group inquiry and thank-you routes where the US consent bridge runs. Group forms, gift cards and other providers are outside the standard ticket purchase metric. Standalone shared pages without a venue path do not enroll. EU pages, partner venues, pricing, advertising tags and checkout remain unchanged.

See js/booking-pilot-scope.js for destination and page allowlists. Version 3 stores venue, a fixed page label and locale. It adds the content placement for other standard ticket triggers that match the same exact venue destination. Campaign slugs, form answers, query strings and raw URLs are excluded. One browser grant spans the pilot, one journey represents a page load, and a withdrawal removes all of that grant's journeys. The original pilot key, file paths, D1 binding and table names stay for compatibility and erasure. Version 1 and 2 rows are Philadelphia only. Never use version 3's wider denominator to infer improvement over earlier tracking.

The approved change to tag 279 expands only the pathname guard from GTM version 116. Publish only after a full container comparison. Release only the US site with BOOKING_JOURNEY_MODE set to us-roller-pilot. Use the current operator-approved deadlines below. Roll back the site to the prior verified US artifact and restore just the guard from v116 if required. Preserve unrelated later changes. For immediate stop use the existing run switch below.

Group results by venue and version. Match each receipt to a single paid admission order in the same ROLLER venue using the exact transaction fingerprint and valid event sequence. Keep unmatched orders unknown. Recheck refunds and late loads before interpreting value. A browser test does not demonstrate production receipt coverage. Check capacity daily with the queries below. The shared limits were removed on December 18. Never raise limits or extend the run automatically.

## Same-page retries

The booking adapter removes the ROLLER script if it errors or loads without a usable API. The fallback stays available and the next click can load the widget again. Concurrent clicks share one pending opener for the same destination.

A version 3 journey keeps its first validated handoff and entry button. Each retry must emit exactly one new CHECKOUT_START with a distinct event ID for that path, venue and checkout. Retry IDs stay in page memory. The observer can continue with the same uniquely bound window. After the fallback closes, a new handoff and a fresh initialization message are required before accepting a purchase. Competing frames, changed sources and uncertain handoffs remain ineligible. A later click seals an already confirmed receipt. The pilot credits at most one order per page and cannot identify which click converted or measure a second purchase on that page.

For an approved US release verify booking-navigation-adapters v5, consent-bridge v6, philadelphia-passive v5 and philadelphia-observer v4. Record the release time and compare only journeys started after it, allowing for older open pages. Compare linked, disputed and missing receipts per venue and device using the existing exact paid-order check. Do not mix pre-release and post-release coverage. Roll back with the previous verified US artifact. No database migration, deadline update or GTM publication is needed.

## December 28 extension

Approval US-ROLLER-20261228-14D extends passive US collection by 14 days to January 13, 2027 at 05:13:37 UTC (January 12 at 9:13:37 p.m. Pacific). Purge by January 14 at 01:39:04 UTC (January 13 at 5:39:04 p.m. Pacific). The original December 30 stop remains in phl_run.ends for audit. Read phl_window.ends for the effective cutoff.

1. Apply scripts/optimization/receiver-extension.sql once after receiver-pilot.sql. This adds an optional bounded extension and replaces two views. Verify the effective deadline stays unchanged.
2. Deploy the US site only. Verify the live commit, consent bridge v5, passive module v4, unchanged GTM hook and all seven venues. Keep rollback available.
3. On the isolated pilot database only, run scripts/optimization/activate-jan12.sql once. Verify both deadlines, stopped=0 and incoming snapshots. Existing grants issued for the full original period carry forward only after the browser checks its proof with the receiver. The server returns the valid expiry without changing the stored grant. Shorter grants retain their own expiration. No new consent or tracking event is emitted.
4. For rollback stop collection first using the switch below. Leave the extension schema installed for erasure. Do not republish GTM for this change. If rolling back before the original deadline, null extended_until and restore purge_at=1798681144 only after confirming the retention decision. Keep the site in withdrawal mode until erasure is complete.

## Daily checks and stop

Use only time-mission-phl-passive-14d on the US account. Run the following aggregate queries through Wrangler D1 with the remote flag.

```sql
SELECT approval, datetime(starts,'unixepoch'), datetime(ends,'unixepoch'),
       datetime(purge_at,'unixepoch'), stopped FROM phl_window;
SELECT (SELECT count(*) FROM phl_grant) AS stored_grants,
       (SELECT count(*) FROM phl_snapshot) AS stored_snapshots;
SELECT date(received,'unixepoch') AS day, json_extract(snapshot,'$.venue') AS venue,
       json_extract(snapshot,'$.page') AS page, json_extract(snapshot,'$.locale') AS locale,
       coalesce(json_extract(snapshot,'$.v'),1) AS version,
       json_extract(snapshot,'$.button') AS placement, json_extract(snapshot,'$.state') AS state,
       disputed, COUNT(DISTINCT json_extract(snapshot,'$.journey')) AS journeys,
       COUNT(DISTINCT json_extract(snapshot,'$.visitor')) AS visitors
FROM phl_review GROUP BY 1,2,3,4,5,6,7,8 ORDER BY 1,2,3,4,5,6,7,8;
```

Stop immediately for checkout or consent failures, duplicate conversions, unexplained disputes or an unhealthy receiver. Stopping also hides the review view. Withdrawal remains available.

```sql
UPDATE phl_run SET stopped=1 WHERE id=1;
SELECT stopped, (SELECT COUNT(*) FROM phl_active) active_grants FROM phl_run;
```

Require stopped 1 and active_grants 0. Restore only the affected GTM hook if needed, preserving unrelated later changes. Remove the bootstrap at the next release. Keep the withdrawal route until erasure is verified. Never restart or extend this approval automatically.

Recompute from current undisputed rows privately before the purge deadline. Reconcile exact receipt digests to authoritative ROLLER records for the same venue, account for missing and disputed claims separately, and retain only approved aggregates. A confirmed browser state alone cannot prove revenue. A page that closes before delivery, a missing identifier, or a direct checkout is a coverage gap. Do not zero-fill it.

At the deadline run scripts/optimization/receiver-purge.sql once on this database and confirm zero records in phl_grant and phl_snapshot. The deadline hides rows automatically but does not physically delete them. Provider recovery history may outlive active rows.

## Reproduction

Run the scoped Vitest contracts and Playwright with tests/optimization/playwright.config.cjs. The suite uses disposable Miniflare and intercepted browser calls. Set TM_LISTENER_HTML to a private copy of the original v115 listener to exercise the exact hook transformation. Never commit the container export.
