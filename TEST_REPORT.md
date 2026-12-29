# V3.0 verification · 2026-12-29

Results apply to this local working tree with disposable fixtures. PASS denotes the specific tested scope. PARTIAL denotes incomplete end-to-end coverage. BLOCKED requires an external resource. NOT TESTED identifies checks that did not run.

## Executed checks

| Check | Result | Passed | Failed |
| --- | --- | ---: | ---: |
| Node API and regression tests, SQLite | PASS | 37 | 0 |
| Same tests, isolated loopback PostgreSQL | PASS | 37 | 0 |
| Playwright Chrome, SQLite scripts | PASS | 12 | 0 |
| Playwright Chrome, PostgreSQL V3 scripts | PASS | 2 | 0 |
| PostgreSQL relay and restart scripts | PASS | 2 | 0 |
| Menu verification against local source | PASS | 1 | 0 |
| Java version comparison cases | PASS | 4 | 0 |
| Java offline APK transfer cases | PASS | 5 | 0 |
| Build and formatting commands | PASS | 2 | 0 |

The second database runs repeat the same scenarios. A browser script contains multiple assertions. The two Node runs skipped zero tests. Counts above exclude external Maps checks and device testing.

## Coverage

| Requirement | Result | Evidence or gap |
| --- | --- | --- |
| Login and persistence | PASS | Mock OTP, DevSMS transport and budget guards, retry limits, expiry, logout, session isolation and saved account data |
| Menu, cart and checkout | PASS | Chrome mobile and desktop, category navigation, edits, persistent cart, saved address, manual entry, back navigation, review, COD, duplicate retry and active receipt reload |
| Tracking and alerts | PASS | Admin status changes, four-stage UI, cancellation, SSE relay and reconnect, offline recovery, unread alerts, audio handling and deduplication in browser |
| Google Maps | PARTIAL | Local browser loaded the Google SDK, tiles and five Places suggestions. Reverse geocoding returned REQUEST_DENIED. Simulated GPS, manual and Leaflet paths passed. Physical GPS was not exercised. |
| Promo management and lifecycle | PASS | Chrome draft and preview, admin activation, SSE announcement, dismissal, timed appearance and expiry, carousel, private entry, one-tap apply, removal, replacement, order and analytics. API cases cover edits, limits, archive and reversal. |
| Promo calculations | PASS | Fixed and percent, minimum shortfall, ceiling, invalid values, stale prices, product and category scope, private exclusion, best valid quote, one-code enforcement, cancellation release and retry. Independent concurrent races tested final global slot and per-phone quota. |
| Business features | PASS | Fixture API cases cover bundle totals, missing or hidden items, cost snapshots, expenses, loyalty earn, redemption, expiry math, reversals, calendar, closure, reports, CSV and admin permissions. Browser scripts exercise settings, combo display and reorder review. |
| Database and release administration | PASS | Migration rerun, previous schema upgrade, backup restore and sequence verification, restart, admin permissions, inactive release filtering and history controls |
| Defensive controls | PARTIAL | Negative input, authorization, origin, price, OTP, session and concurrency cases passed. See [security scope](SECURITY_REPORT.md). |
| Performance | PARTIAL | Lighthouse and throttled Chrome measurements completed. No production field data or Android startup samples. |
| Android update | PARTIAL | Package and asset checks, numeric comparisons and offline transfer cases passed. Real GitHub transfer, installer, permission and WebView checks still require a signed build and device. |
| Signing and background FCM | BLOCKED | Original keystore and password file unavailable. No Firebase project integration or device available. |
| Real SMS, live push, production rollout, human checkout timing | NOT TESTED | No live messages or publication authorized. Browser timing is automated. |

## Reproduction

1. Run `npm ci`, `npm run build`, `npm run lint` and `npm test` from the project root with Node 24. Use an empty test environment and leave `QP_TEST_PG` unset for SQLite. The fixture disables outbound providers.
2. Run `node test/<name>.js` for `browser`, `account-browser`, `v26-browser`, `v27-browser`, `v28-browser`, `fast-browser`, `storefront`, `latency`, `resilience`, `recovery`, `v30-browser` and `promo-browser` using Chrome and Playwright. The legacy flows now follow the separate checkout steps and one-shot alarm behavior. The menu comparison used `node test/verify-menu.js ../.cache/menu.html`.
3. For the database rerun use only a disposable loopback PostgreSQL instance at 127.0.0.1, with a private test `DATABASE_URL` and `QP_TEST_PG=1`. The fixture creates randomized schemas. Rerun `npm test`, `npm run e2e:v30` and `npm run e2e:promo`. Run `node test/relay.js` and `node test/postgres-restart.js` with the local TLS test configuration. Never use a deployed database.
4. Build the [inspection APK](RELEASE_NOTES.md). Run `javac -encoding UTF-8 -d qa/v3-java android/src/UpdateTransfer.java test/UpdateTransferTest.java` then `java -cp qa/v3-java com.qaroqchipizza.app.UpdateTransferTest <apk-path> <lowercase-sha256>`. This uses the actual file bytes with in-memory streams. It checks older, equal, inactive and newer versions, interrupted transfer, successful retry, short, excess and corrupted content.
5. See [performance](PERFORMANCE_REPORT.md) for repeatable lab commands. Treat Google access and actual device checks as separate integration work.
