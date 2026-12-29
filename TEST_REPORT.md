# 3.1.0 · Android 2.0.3 (7) · 2026-12-29

## 3.1 va Android 2.0.3 uchun yakuniy mahalliy sinovlar

- Node 24.24.0, build va lint o‘tdi. SQLite 52/52, alohida PostgreSQL 52/52. Yangi sinov tarixni faqat bir marta, rozilik, telefon va avvalgi qurilma sessiyasi mos kelganda ko‘chiradi.
- Chromium’da v30, promo, account, alarm, indicator, recovery, fast, resilience, map, v31, storefront, latency o‘tdi. Eski ssenariylarda test uchun ajratilgan 3.0 rejimi ishlatiladi. 3.1 da profil majburiyligi alohida tekshiriladi.
- 320–1440 px, 30 buyurtmali admin paneli, xarita markazi, sun’iy yo‘ldosh qatlami va marshrutni qayta urinish tekshirildi. Google javoblari bu safar simulyatsiya qilindi.
- Lokal 20 buyurtmada admin ekranigacha mediana 30,281 ms va P95 43,004 ms. Render tezligi o‘lchanmadi.
- 58 mm, 80 mm, A4. Har bir PDF bir sahifa. Chop etishda rasmni qaytadan yuklash xatosi tuzatildi. 220 dpi da ZXing uchala QR-koddan ham https://qaroqchi-pizza-x9de.onrender.com/ manzilini o‘qidi.
- APK ZIP, zipalign, v2/v3 imzo, 2.0.1 va 2.0.2 bilan sertifikat tengligi, JVM 9/9 o‘tdi. Chromium APK ichidagi 89 resursni solishtirdi. 3.0 serverida qo‘lda manzil yozib yetkazish va 3.1 da olib ketish sinovlari o‘tdi. Server o‘zgarganda mahalliy kontakt profilga kirish huquqini bermaydi.
- Jismoniy Android, termal printer, Firebase va jonli Google Routes bu sessiyada sinovdan o‘tkazilmadi.

## Takroriy tekshiruv

`npm ci`, `npm run build`, `npm run lint`, `npm test`. Chromium uchun QP_BROWSER=chromium. `node test/apk-browser.js <apk>` yangi serverni ishlatadi. QP_V30_ROOT ga 0c5aa99 nusxasining yo‘lini berib eski serverni sinang. Har ikki nusxada bog‘liqliklarni o‘rnating.

`node test/transition.js <0c5aa99 papkasi>` uchun NODE_ENV=test, QP_TEST_PG=1 va faqat 127.0.0.1 dagi vaqtinchalik PostgreSQL DATABASE_URL kerak. 3.0 ning ishga tushish tekshiruvi 004 va shu tarmoqning 005 nusxasida ishladi. 005 ni takrorlash o‘zgarish kiritmadi. Begona 005 nazorat qiymati rad etildi.

## Avvalgi sessiya qaydlari

## Takroriy tekshiruv · 2026-12-29

| Natija | Tekshiruv |
|---|---|
| PASS | Node 26.15.0, npm run build, npm run lint, SQLite 51/51, ajratilgan PostgreSQL 51/51, ikki server orasida SSE, TLS orqali ikki restart, profil, sessiya, rasm va tiklash. |
| PASS | Chrome’da e2e, v31, map, account, promo, v30, fast, alarm, indicator, recovery, resilience, latency va storefront. v31 va map PostgreSQL’da ham o‘tdi. Oldingi 39 test va eski brauzer oqimlari moslik rejimida. 12 ta v31 testi, map, v31, APK va restart majburiy ro‘yxatdan o‘tishni ishlatadi. |
| PASS | 320/360/390/430/768/1440 px. Forma, parol ko‘zi, Qo‘llash tugmasi, 30 kartali doska, pin joylashuvi. Bildirishnoma tanlovi, ikki oynada chiqish, bir telefon bilan alohida profil, buyurtma tarixi va aksiya limitlari. |
| PASS | Lokal demo, Google satellite qayta ochilishi, Places 5 ta taklif va tanlov, Geocoding v4, DRIVE 41.687210,60.739834 → 41.691023,60.745908, 1 009 m va 208 s. GPS koordinatasi Chrome’da berilgan. 2 460 m sinov javobi. 79 999/80 000/80 001 so‘m uchun sinov tarifida 7 460/0/0, 7 001 m da 7 000 m chegaradan tashqarida rad etildi. Jonli bazaviy haq 0. |
| PASS | 58 mm, 80 mm va A4 PDF hamda alohida chegirmali 80 mm chek. Har biri 1 sahifa. PDFium va ZXing QR kodlaridan https://qaroqchi-pizza-x9de.onrender.com/ qaytdi. Sinov cheki 45 000 − 3 000 + 7 460 = 49 460 so‘m. Qayta chiqarish va Google Maps haydash yo‘nalishi tekshirildi. |
| PASS | Lokal Chrome’da qayta ochilgan menyu 372 ms (SQLite), 357 ms (PostgreSQL), bittadan kuzatuv. 20 buyurtma uchun yuborishdan admin kadrigacha mediana 20,536 ms, p95 60,748 ms. Render sovuq ishga tushishi va mobil ilova starti o‘lchanmadi. |
| PARTIAL | Android 2.0.3 (7), minSdk 24, targetSdk 35. AAPT, zipalign, ZIP CRC, JVM 9/9. `node test/apk-browser.js <apk>` 89 faylni taqqosladi va Chrome’da oflayn xatosidan tiklanish, savat, orqaga qaytish va olib ketish buyurtmasi o‘tdi. Imzo yo‘q. |
| BLOCKED | [Reliz shartlari va Neon](HANDOFF.md). Production 005, yangi checkout, push, deploy, imzolash, GitHub Release va fon push bajarilmadi. |
| NOT TESTED | Jismoniy Android, emulyator, haqiqiy GPS, qurilma bildirishnomalari va termal printer. |

Lokal dalillar `qa/v31/` ichida. `audit-qa.png`, `audit-large.png`, `audit-prints.png`, `google.png`, `review.png`, `apk-chrome-360.png`, `discount-80.pdf` va `recheck-*.log` Gitga kiritilmaydi.

## Avvalgi sessiya

Build, lint, SQLite 50/50, loopback PostgreSQL 50/50. e2e:map, v31, v30, account, promo, alarm, indicator, recovery, fast, resilience, latency, storefront va asosiy e2e. Lokal Chrome qayta ochilgan menyu 321 ms (bitta o‘lchov). 20 buyurtmaning kadrgacha median vaqti 26,7 ms, p95 56,35 ms. 30 kartali panel, 320/360/390/430/768/1440 px skrinshotlar va uch PDF `qa/v31/` ichida. Har biri bir sahifa, QR-kodlari jonli saytga ochiladi. Sinov ma’lumotlari. Android JVM 9/9.

Yangi qat’iy sinovlar `test/v31.test.js`, `npm.cmd run e2e:v31` va `npm.cmd run e2e:map`. Avvalgi 39 sinov va eski brauzer ssenariylari NODE_ENV=test doirasidagi moslik muhitidan foydalanadi. Real Google natijalari va cheklovlar [HANDOFF.md](HANDOFF.md) da.
---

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
