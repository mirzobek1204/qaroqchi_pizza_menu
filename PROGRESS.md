# 3.1.0 · Android 2.0.3 (7) · 2026-12-29

Yangi [sinov natijalari](TEST_REPORT.md) va [imzolangan build](RELEASE_NOTES.md) tayyor. Ishchi tarmoq Render yangilanishidan ajratilgan.

## Avvalgi sessiya qaydlari

Lokal qayta tekshiruvda SQLite va PostgreSQL 51/51, JVM 9/9. Ikki DPAPI nusxasida 005 va rollback sinovi o‘tdi. 2.0.1 APK bilan yangi menyu 401 qaytardi. [Joriy reliz to‘siqlari](HANDOFF.md).

Lokal mijoz, admin va Android 2.0.3 manbalari tayyorlandi. Jonli bazada uchta restoran sozlamasi yangilandi. [Tekshiruv va reliz holati](HANDOFF.md).
---

# Qaroqchi Pizza V3.0 · local progress · 2026-12-29

- **PASS** Added the active-order navigation indicator across the V3.0 storefront and Android's bundled storefront: cached count on restart, SSE-backed refresh, active status filtering, red badge/background, reduced-motion-safe pulse and zero/one/multiple browser coverage.

## Completion checkpoint · 2026-12-29

- **PASS** Local checkout, cash orders, tracking, campaign lifecycle, both quota races, admin reports and access checks. SQLite 37/37, loopback PostgreSQL 37/37, Chrome 12/12 SQLite and 2/2 PostgreSQL. Build, lint, relay and restart passed. The disposable PostgreSQL cluster in qa/pg30 was stopped. The isolated SQLite preview remains at http://127.0.0.1:3240/ and http://127.0.0.1:3240/admin.
- **PARTIAL** Android update logic passed 9/9 offline JVM cases. The unsigned file passed AAPT, alignment, SHA-256 and 89 asset checks. Google Maps tiles and Places worked. Reverse geocoding returned REQUEST_DENIED.
- **BLOCKED** No original signing files, Android device or emulator, or Firebase configuration. Prior releases share a certificate. Signing compatibility of the new APK cannot be established until it is signed with the same key.
- **NOT TESTED** Device installation, Android foreground and background notifications, real SMS, remote APK download, human checkout time and field INP.
- **Inspection file** Qaroqchi-Pizza-v1.0.2-UNSIGNED.apk in the project root, com.qaroqchipizza.app, 1.0.2 (3), 2,289,282 bytes, SHA-256 177d329b8f7ec66ac7f01492b0467a6717f06339458595be1076c340282b1e86. Never publish this file. See [release instructions](RELEASE_NOTES.md).
- **Resume** Preserve the open merge and new files. No unresolved paths remain. Review the working tree together with the index. Continue with the signing environment and device QA when available. No remote changes were made.

## Starting audit

Local branch `release/qaroqchi-pizza-v2` had an unfinished merge between `1b216bc` and `2871291`. Both used Android 1.0.1 (2). The broken merge could not serve as a benchmark. Measurements use the last runnable local HEAD.

| Initial classification | Areas inspected |
| --- | --- |
| IMPLEMENTED | Node and Express, PostgreSQL migrations and SQLite fallback, menu, guest and account sessions, DevSMS, address book, pickup and cash delivery, idempotency, order transitions, SSE, admin guard, archive, Android release management, automated fixtures and V2 docs |
| PARTIAL | Promo scheduling and quotas, redemption history, public discovery, lifecycle reporting, GPS and Maps, receipt restoration, business hours, admin sound, Android update checks and transfer UI, mobile checkout and performance |
| BROKEN | Nine unresolved merge paths affected ignore rules, Java, Android build, shared client, map loading, storefront, service worker, asset generation and account regression. Cancelled orders still consumed promo quota. |
| MISSING | Full-page checkout, cart-aware promo recommendations, independent campaign announcements and preview, loyalty ledger, bundles, reorder, daily cost snapshots by order, expense entry, profit CSV, holiday calendar and background FCM |

## Work log

1. **P0** Resolved the nine conflicts. Preserved the V2.8 address module, Android back handling and receipt recovery along with the incoming thumbnail and menu preview work. Tightened OTP attempt handling, validation, error handling and dependency versions. Added an isolated preview command.
2. **P1** Replaced the checkout popup flow with full-screen hash routes and sticky actions. Added summary, COD confirmation, return navigation, tracked receipt and four customer stages. Extended the existing promo tables and admin forms, backend quote and final validation, cart recommendations, carousel and announcement lifecycle.
3. **P2** Upgraded the Java WebView shell and update workflow to 1.0.2 (3), including retry, cancellation, package, signer, integrity and version checks. Kept update history and owner-controlled activation.
4. **P3** Added the finance dashboard, cost and wallet administration, daily and monthly data, CSV, campaign metrics and deduplicated order alerts.
5. **P4** Added the disabled-by-default loyalty ledger, refund handling, variant bundles, reorder review and Asia/Tashkent holiday calendar.
6. **P5** Integrated optimized assets, loading and motion changes, safe areas and reduced motion. Updated compression and sharp. Measured mobile performance against the local baseline.
7. **P6** Both database suites now pass 37/37. The separate quota race uses three guest sessions sharing one normalized phone and no global cap. Chrome passed 12 SQLite scripts and two PostgreSQL reruns. Fixed the Windows APK asset separator issue. Verified 89 packaged files and nine JVM cases. The APK remains unsigned.
8. **P7** Added [handoff](HANDOFF.md), [tests](TEST_REPORT.md), [security](SECURITY_REPORT.md), [performance](PERFORMANCE_REPORT.md), [release notes](RELEASE_NOTES.md) and [remaining checks](TODO.md).

This is a local candidate. No deployment, production database operation, real campaign activation, release publication or remote Git write was performed.

---

## V2 archive

Historical notes follow. The V3 instructions above supersede the previous launch, deployment and test guidance.

# Qaroqchi Pizza V2.7

Lokal testlar o‘tdi va Android APK imzolandi. Production bazasi va serveri yangilanmadi. [V2.7 qo‘llanmasi va sinovlar](V27.md)

---

# Qaroqchi Pizza · V2.6

V2.5 ishchi nusxasi davom ettirildi. Asl pitsa banneri statik, ikkilamchi aksiyalar alohida. Variant, savat, sevimlilar, to‘rt bosqichli kuzatuv, baho va manzil tanlash mobil ekranlarga moslandi. Menyu va buyurtma so‘rovlari uchun alohida versiya hisoblagichlari aksiyali buyurtma paytida bir-birining javobini bekor qilishini oldini oladi.

Admin bo‘limlari, SSE hodisalari, ovoz, hisobot, audit, Tashkent jadvali va real xarita qo‘shildi. PostgreSQL va SQLite sinovlari muvaffaqiyatli. Lokal 20 buyurtma uchun p95 59.203 ms. [Natijalar va cheklovlar](RELEASE_NOTES.md). Production o‘zgartirilmadi.

---

## Tarixiy qaydlar

Quyida oldingi versiyalar saqlangan. V2.6 uchun yuqoridagi ko‘rsatmalar amal qiladi.

# Qaroqchi Pizza

## 2026-12-28 · V2.5 lokal UI va integratsiya bosqichi

- `preview:local` mavjud `.env` qiymatlarini o‘qiydi, lekin DB ulanishini SQLite `data/local-v25/menu.db` ga majburlaydi. Lokal muhit admin akkaunti xeshlangan holda yaratiladi yoki yangilanadi.
- Google Maps JavaScript loaderi, browser GPS ko‘rsatkichi va Places autocomplete qo‘shildi. Google key mavjud bo‘lmagan holat uchun qo‘lda manzil fallbacki saqlandi.
- Desktop katalog kartalari ixcham gorizontal o‘lcham selectoriga, mobil kartalar ikki ustunli ko‘rinishga va tanlash bottom sheet oqimiga o‘tkazildi.
- Admin mahsulot formasiga `Menyuda ko‘rsatish`, rasm previewsi, o‘lcham/narx satrlari va Buyurtmalar ekraniga tezkor `+ Taom qo‘shish` qo‘shildi. Mobil pastki navigatsiya asosiy uch bo‘limga qisqartirildi.
- `npm.cmd run build`, `npm.cmd run lint`, `npm.cmd test`, storefront E2E, admin E2E va account E2E lokal testlar bilan tekshirildi. Screenshotlar `qa/v25/` da saqlandi.

Cheklovlar

- Google Maps’ning haqiqiy plitalari va Places quota holati Demo key ruxsatlariga bog‘liq. Avtomatlashtirilgan testlarda tashqi xarita mock qilinadi.
- Android fizik qurilmasida GPS aniqligi, virtual klaviatura, PWA o‘rnatilishi va fon audio sinovdan o‘tkazilmagan.

## 2026-12-28 · V2.4 lokal

- `release/qaroqchi-pizza-v2` ustida Express interfeysi yangilandi. Asl mustaqil sahifa, 34 ta WebP taom rasmi va logotiplar o‘zgartirilmadi. Mahalliy menyu nusxasi bo‘yicha 7 toifa va 68 narx mos. 32 ta taom ochiq, 2 ta ichimlik V2.3 qoidasiga binoan narxi tasdiqlanguncha yopiq.
- Asl qizil va krem ranglar, navigatsiya, 4 slaydli hero, ixcham toifalar, birinchi qatordan keyingi aksiya va och rangli footer. Soat Asia/Tashkent bo‘yicha daqiqa almashganda va sahifaga qaytganda yangilanadi. Tarmoqsiz ham ishlaydi.
- Variant 02 o‘lcham va narx qatorlari, alohida miqdorlar, sevimlilar, tafsilotlar, qo‘shimchalar, buyurtma tarixi, +998 kirish va mehmon rejimi tekshirildi. OTP uchun 60 va 180 soniyalik muddatlar server qoidalaridan olinadi. Chegaralar o‘zgarmadi.
- Qidiruvdan boshlanadigan manzil oynasi takliflar, to‘liq ekran, GPS, pin, qo‘lda kiritish va saqlashni qo‘llaydi. Sinov rejimi tashqi tarmoqqa chiqmaydi. Yandex va MapLibre testlari soxta SDK bilan bajarildi. Haqiqiy geokoder va qurilma tekshiruvi ochiq.
- `npm.cmd run build`, `npm.cmd run lint`, 20/20 API, Chrome E2E, account, storefront, resilience, recovery va menyu solishtirish sinovlari o‘tdi. Qo‘shimcha sinovda server saqlagandan so‘ng javob uzildi, sekin qayta urinish va ikki marta bosish natijasida bitta yozuv qoldi.
- 320×568, 360×800, 375×812, 390×844, 412×915, 430×932, 768×1024, 820×1180, 1024×768, 1280×720, 1366×768, 1440×900 va 1920×1080 tekshirildi. Chrome’da 200% ildiz shrift o‘lchami, uzun matn, fokus, qisqartirilgan harakat ham tekshirildi. 320 px da narx, 1024 px da kattalashtirilgan sarlavha, xaritani kengaytirish va mobil oynalardagi ortiqcha bo‘shliq tuzatildi.
- Bir to‘liq E2E yurishida dastlabki Web Audio signali 119 ms, eslatma 15 051 ms, qabuldan keyin 15,7 soniya jimlik. SSE tiklanishi va zaxira so‘rovi alohida tekshirildi. Zaxira tekshiruvi 11 373 ms da yangilandi. Bu raqamlar fizik karnay o‘lchovi emas.
- Bir martalik, cheklovsiz lokal Chrome o‘lchovida 390×844 uchun LCP 788 ms, 1440×900 uchun 296 ms. Dastlabki 1,5 soniyada ikkala oynada ham CLS 0. Mahalliy menyuning 32 ta rasmidan mos ravishda 8 va 12 tasi shu vaqtgacha yuklandi. Bu natija haqiqiy mobil tarmoq tezligini ifodalamaydi.
- PWA statik keshida menyudagi rasmlar yuklangach 46 ta yozuv. API, admin va yuklamalar yo‘q. Tarmoq uzilganda qayta yuklash, soat va qayta ulanish sinovdan o‘tdi.
- [Lokal menyu](http://127.0.0.1:3240/) va [admin](http://127.0.0.1:3240/admin) ishlaydi. Ekranlar `qa/v24/` da. [Topshirish qaydlari](HANDOFF.md). Hech qanday deploy, push, Neon ulanishi, haqiqiy SMS, balans so‘rovi, to‘lov yoki Telegram xabari bajarilmadi.

Quyida oldingi versiyalarning tarixiy qaydlari berilgan.

## 2026-12-28 · Neon PostgreSQL va Render Free

TLS ulanishi tekshirildi. Ikkala sxemada asl satrlar, 11 indeks va 13 tashqi kalit tekshirildi. Versiyani qayta tekshirish va mahalliy zaxira olish o‘tdi. Ajratilgan sxemada qayta tiklash va server restartidan so‘ng hisob, buyurtma, admin cookie hamda rasm o‘qildi. PostgreSQL va SQLite API testlari 20/20. Neon Chrome sinovlari, promo yangilanishi, SSE, ovoz, hisob, QR, manzil va fikrlar tekshirildi. Yangi buyurtma signali 1449 ms. Bildirishnomalarni zaxira tekshirish 12 205 ms. Render konfiguratsiyasi tayyor. Hosting va pullik SMS ishga tushirilmadi.

## 2026-12-28 · V2.3 jonli tekshiruv natijalari

Port 3000 dagi takroriy preview jarayoni aniqlandi. Zaxira olingach server yangilandi. [Sayt](http://localhost:3000/), [admin](http://localhost:3000/admin), [holat](http://localhost:3000/healthz), menyu va mijoz sessiyasi HTTP 200 qaytardi. Sessiyasiz admin buyurtmalari HTTP 401 qaytardi.

### DevSMS va mijoz hisobi

- [DevSMS V1](https://devsms.uz/docs/api?lang=uz) so‘rov shakli, `Bearer` autentifikatsiyasi, 3 va 4-shablonlar va `Idempotency-Key` tekshirildi. Jonli `GET /api/v1/balance` muvaffaqiyatli tekshirildi. Jonli SMS so‘ralmadi. Yuborish ruxsati, yetkazish va haqiqiy tarif [egasining bitta qo‘lda sinovi](HANDOFF.md) uchun qoldi.
- Balans band qilinadigan summadan kam bo‘lsa, so‘rov to‘xtaydi. Qo‘lda sinash oynasida pullik SMS ogohlantirishi bor. Kod so‘ralgach qayta yuborish yashiriladi. 214 so‘mlik umumiy limit bir urinishda band qilinadi. 24 soatlik limit o‘tgach ham umumiy limit o‘z-o‘zidan tiklanmaydi.
- `npm.cmd test` 20/20 o‘tdi. Soxta transportda 59 999 ms va 60 000 ms chegarasi, 180 soniyada kod tugashi, besh xato, bir martalik tasdiqlash, qayta kirish, parallel so‘rovlar, balans xatosi, timeout, sutkalik va jami limit tekshirildi.

### Xaritalar va regressiya

- Haqiqiy Chrome sinovida `localhost` orqali Yandex SDK, CSS va raster plitalari HTTP 200 qaytardi. SDK skriptidagi ortiqcha CORS talabi olib tashlandi. CSP faqat kerakli Yandex statik katalogiga kengaytirildi. `unsafe-eval` yoqilmadi. OpenFreeMap vektor plitalari va MapLibre ishladi. Har ikki xaritada manba yozuvi, marker, nuqta tanlash va sudrash tekshirildi. `127.0.0.1` uchun Yandex 403 berdi va avtomatik OpenFreeMap ishga tushdi.
- `npm.cmd run e2e` 320–1920 px oralig‘idagi 9 kenglikda o‘tdi. Qidiruv, savat, yetkazish, olib ketish, buyurtma holatlari, SSE, ikki admin oynasi, savdo natijasi, katalog, to‘xtatish va chiqish tekshirildi. Ovoz 111 ms, eslatma 15 148 ms, qabuldan keyin 15,7 soniya jimlik.
- `npm.cmd run e2e:account` o‘tdi. Avval tashqi so‘rovlar to‘liq bloklanmagani sabab xaritasiz holat sinovi beqaror edi. HTTPS so‘rovlari endi protokol bo‘yicha bloklanadi. Vaqtinchalik bazada registratsiya, kod oynasini qayta ochish, login, profil, manzil roziligi, sevimlilar, promo, tarix, fikrlar, QR, GPS simulyatsiyasi va qo‘lda manzil kiritish tekshirildi. Preview admini yaratilmagan.
- `node test/recovery.js` o‘tdi. Ovoz ruxsati tiklandi, SSE o‘rniga zaxira so‘rovi 10 405 ms da ishladi. PWA v23-7 keshidagi 13 resurs, oflayn holat va qayta ulanish alohida tekshirildi.
- `npm.cmd run build`, `npm.cmd run lint`, `node test/verify-menu.js ../.cache/menu.html` o‘tdi. 34 ta yozuvdan 32 tasi narx bilan saytda. Ikkala baza nusxasida migratsiya ikki martadan o‘tdi. SQLite yaxlitligi va tashqi kalitlari xatosiz.
- Asl `.env` va asosiy baza nazorat summalari o‘zgarmadi. Preview ma’lumotlari saqlandi. Sinov buyurtmalari faqat ajratilgan bazalarda yaratildi. Ushbu sinov vaqtida deploy bajarilmadi.

Quyidagi qaydlar oldingi bosqichlarga tegishli.

## 2026-12-27 · UI/UX ishlarini keyingi sessiyaga topshirish

- [HANDOFF.md](HANDOFF.md) ichida ishga tushirish, arxitektura, mavjud funksiyalar, cheklovlar va dizayndan keyingi sinovlar yozildi. Keyingi ishni shu fayldan boshlang.
- Mahalliy tekshiruvda `/`, `/admin`, `/healthz` va `/api/menu` HTTP 200 qaytardi. Menyuda 34 ta mahsulot bor. Sessiyasiz `/api/admin/orders` HTTP 401 qaytardi. Preview server ishlayapti.
- Quyidagi to‘liq sinovlar oldingi ishlab chiqish bosqichiga tegishli. Topshirish vaqtida interfeys, server kodi, sozlamalar va baza yozuvlari o‘zgartirilmadi. GitHub yoki tashqi serverga hech narsa yuborilmadi.
- Mahalliy kod va dizayn nusxasi uchun joy — `../.cache/qaroqchi-ui-baseline-20261227.zip`. Maxfiy fayllar, bazalar, yuklamalar va o‘rnatilgan paketlar nusxaga kirmaydi. Ishchi papkadagi asl fayllarni saqlang.

## Dastlabki holat va amalga oshirilgan ishlar

- Dastlabki tekshiruv. Express, SQLite WAL, 12 namuna taomi, 5 toifa, bo‘sh admin va buyurtma jadvallari. Ichki Git repozitoriy yo‘q. .env va asl baza saqlanadi.
- MASTER-PROMPT, ZIP, 5 namuna rasm va MP3 topilmadi. logo-1.png mavjud. Rasmiy saytni ochish, ImageGen va avtomatik ruxsat xizmati sessiya xatosi bilan to‘xtadi. Faqat Qaroqchi Mix narxlari tasdiqlangan.
- Node 26 uchun eski native modul mos kelmadi. Node SQLite, Sharp, Manrope, Lucide va Playwright bilan mahalliy ish davom etmoqda.Rasmiy HTML olindi. 34 ta yozuv, 12 ta pitsada 48 narx, 20 ta bitta narx va 2 ta so‘rov asosidagi ichimlik. Dastlab /api/menu 500 xatosi aniqlandi. Migratsiya va import tayyorlandi.
API, SSE, Telegram adapteri, tasvirlar, mijoz menyusi, savat va kuzatuv qo‘shildi. Asl baza ishlatilmadi.
Chrome 390 va 1366 da asosiy ko‘rinish tekshirildi. Admin, tarix, statistika, stop-list, sozlamalar, banner va Web Audio qo‘shildi.
API 8/8. E2E birinchi tekshiruvda statistikani juda erta o‘qidi. Panel javobini kutish qo‘shildi. Ikkinchi sinov o‘tdi. Ikki oynada bir signal 69 ms va takrorlash 15178 ms. Eski baza nusxasida 34 ta rasmiy, 12 ta namuna, integrity_check ok.

## Yakuniy tekshiruv

- Brif, ZIP, MASTER-PROMPT, beshta dizayn va audio/new-order.mp3 ish maydonida topilmadi. Asl logotip saqlandi. 34 ta WebP va banner ImageGen bilan yaratildi.
- Rasmiy Netlify menyusining mahalliy HTML nusxasi test/verify-menu.js yordamida tekshirildi. 7 toifa, 34 yozuv, 68 ta aniq narx. Ikki ichimlik uchun telefon orqali narx so‘raladi.
- Eski bazaning faqat nusxasi migratsiyadan o‘tkazildi. 12 namuna va 34 menyu yozuvi saqlandi. Eski bazaning yetkazish haqi 15 000 so‘m. Bepul yetkazish alohida preview bazasida ishlaydi. Asl .env va baza yozuvlari o‘zgarmadi.
- 9/9 API sinovi o‘tdi. Telegram uchun soxta transport ishlatildi. Haqiqiy xabar yuborilmadi. Zaxira nusxasi, qayta ochish, SQLite yaxlitligi, ruxsatlar, promokod, yuklash va parallel so‘rovlar tekshirildi.
- Buyurtma taymerining barcha elementlarini tanlash tuzatildi. Kengaytirilgan Chrome E2E o‘tdi. Mijoz va admin alohida kontekstlarda, ikkita admin oynasi, birinchi signal 86 ms, takrorlanish 15031 ms, qabuldan keyin 15,7 s jimlik. Rad etish qolgan buyurtma signalini saqladi. Mijoz bekor qilgach to‘xtadi. Tushum 205 000 va 285 000 so‘m bo‘ldi. Bu faqat sinov ma’lumotlari.
- node test/recovery.js o‘tdi. Audio bloklanishi, qayta urinish, ovoz balandligi va o‘chirish, SSE uzilganda 10933 ms ichida yangilanish tekshirildi. Jismoniy karnay ovozi tekshirilmadi.
- 320, 360, 390, 430, 768, 1024, 1366, 1440, 1920 px skrinshotlari qa papkasida. Mijoz va admin tasvirlari ko‘zdan kechirildi. Sana va skrinshot boshlanish joyi tuzatildi.
- npm run build, npm run lint va node --check o‘tdi. Alohida typecheck skripti yo‘q. Preview 127.0.0.1 port 3000 da ishlaydi. Admin yaratish uchun README.md ga qarang. GitHub va ishlab turgan saytga o‘zgartirish yuborilmadi.

## 2026-12-28 · V2.0 premium UI bosqichi

- Cinematic dark hero carousel qo‘shildi. To‘rtta lokal food background, 6 soniyalik autoplay, crossfade, zoom, progress indikatorlari, oldingi/keyingi, pause/resume, reduced-motion, hidden-tab pause va mobile swipe ishlaydi.
- Kategoriya kartalari, Kapitan tanlovi, xizmat promo bo‘limi va premium light footer qo‘shildi. Footerdagi kategoriya linklari tegishli mahsulotlarga scroll qiladi.
- Product detail oynasiga recently viewed asosidagi va lokal category/popular fallback tavsiyalari qo‘shildi.
- Narxsiz Coca-Cola / Fanta / Sprite hamda Energetik Ichimliklar customer menu API’dan yashirildi. Admin katalogi va database yozuvlari saqlanadi.
- PWA manifest, service worker, versioned static cache va offline status xabari qo‘shildi. API, auth, SSE, buyurtma hisoblari va SQLite o‘zgartirilmadi.
- `npm.cmd test` 9/9, `npm.cmd run e2e` barcha mavjud responsive va order/audio oqimlari bilan o‘tdi. `npm.cmd run build` va JS syntax checks o‘tdi.

## Release

- `release/qaroqchi-pizza-v2` GitHub branchi push qilindi.
- Verified remote SHA `8d516c0847e09e4306ed7c2cef0836bef3ead195`.
- PR yaratish URL’i GitHub tomonidan berildi, lekin `gh` CLI mavjud emas.

## 2026-12-28 · V2.3.0 map, ordering, promotions and customer access

- Added lazy Yandex Maps JS API 3.0 loading with one SDK promise, Referer-compatible browser key delivery, CSP permissions, exact Beruniy coordinates, branded restaurant and draggable delivery markers, GPS-on-demand, map cleanup, navigation links and a manual fallback.
- Added checkout location preview, apartment and landmark fields, session persistence, header synchronization, coordinate validation and admin Yandex/Google navigation links. Restaurant coordinates are editable in settings.
- Added self-hosted Outfit and DM Sans WOFF2 assets, lighter body typography, `Savatga` bag CTAs, mobile overflow fixes and an accessible hidden autoplay stop control.
- Added campaign-backed promo codes with fixed, percentage and free-delivery discounts, scheduling, limits, scopes, announcements, analytics, pause/archive/duplicate actions, atomic redemption records and the isolated `PIZZA20` preview seed.
- Added optional phone authentication with hashed OTP records, Eskiz hooks, local mock SMS, resend throttling, expiry, five attempts, revocable 30-day sessions, logout and an authorized admin customer list. Guest checkout remains unchanged.
- Added `test/v23.test.js`. `npm.cmd test` passes 11/11. `npm.cmd run e2e`, `npm.cmd run lint` and `npm.cmd run build` pass.

Known limitations are restricted-sandbox blocking of external Yandex tiles, absent local Eskiz credentials, and a browser-local address book instead of a server-side multi-address account feature.

## 2026-12-28 · V2.3 davom ettirildi

96 ta ishchi fayl va SQLite bazalarining tekshirilgan mahalliy nusxalari ../.cache/v23-resume-20261228-115533 ichida. Asl .env nusxaga kirmadi. Eski CHECK cheklovi so‘mdagi chegirmani rad etgan. Mijoz buyurtmalari mehmon cookie fayliga bog‘langan, aksiyalar va taomlarda arxiv tugmasi bir xil amalni bajargan. Tuzatishlar va alohida sinovlar boshlandi.

### V2.3 · Jonli ulanishdan oldingi mahalliy tekshiruv

DevSMS V1 transporti loyiha egasi bergan sxema bilan tayyorlandi. SMS kaliti faqat serverda qoladi. Yangi mijoz uchun 3, kirish uchun 4-shablon. Har so‘rovda alohida UUID, tranzaksiyali limit, 180 soniyalik kod, 60 soniya kutish va beshta urinish. Bir martalik sinov chegarasi 214 so‘m. Tashqi balans tekshiruvi tarmoqda EACCES bilan to‘xtadi. Ruxsat xizmati sessiyasi bekor qilingan. Rasmiy hujjatni mustaqil tekshirish va haqiqiy SMS yuborish bajarilmadi. Jonli bazada SMS xarajati bo‘lmadi.

| Yo‘nalish | Holat |
| --- | --- |
| DevSMS V1 so‘rov shakli, soxta transport va limit | IMPLEMENTED |
| Jonli balans va rasmiy hujjat | BLOCKED |
| Telefon orqali haqiqiy SMS yetib borishi | PARTIAL |
| Hisob, 30 kunlik sessiya, rozilik bilan manzillar, sevimlilar, tarix, admin nazorati va mehmon savati | IMPLEMENTED |
| Yetkazish, olib ketish, bepul tarif, promo, tarix, tahlil, navigatsiya va baholash | IMPLEMENTED |
| Yandex, OpenFreeMap, GPS va markerlar | PARTIAL · simulyatsiya o‘tdi, haqiqiy plitalar tekshirilmadi |
| Mobil interfeys, PWA keshi, SSE, Web Audio, QR SVG | IMPLEMENTED · telefon apparati va haqiqiy domen tekshiruvi ochiq |

- npm test 18/18. API, OTP, DevSMS soxta javoblari, mablag‘ band qilish, vaqt tugashi, ikki sessiya, ruxsat, chegirmalar va QR.
- npm run e2e va npm run e2e:account o‘tdi. Chrome 320, 360, 390, 430, 768, 1024, 1366, 1440 va 1920 px. Savat, toifalar, qidiruv, ikki admin oynasi, fikr, xarita simulyatsiyasi va QR tasviri. Web Audio 115 ms, eslatma 15 034 ms. Qabul qilingach 15,7 soniya jimlik.
- node test/recovery.js o‘tdi. Ovozga qayta ruxsat, ovoz balandligi, o‘chirish va SSE uzilishidan keyin 9 478 ms ichida zaxira yangilanish.
- npm run build, npm run lint va node test/verify-menu.js ../.cache/menu.html o‘tdi. 34 ta rasm, 32 ta narxli ommaviy mahsulot. Har ikki bazaning alohida nusxasida migratsiya ikki marta bajarildi. integrity_check ok, foreign_key_check bo‘sh.
- Previewda bosh sahifa, admin va healthz HTTP 200. Admin sessiyasiz buyurtmalar HTTP 401. PWA statik keshi va internet uzilib qaytishi tekshirildi. Asl .env tahrirlanmadi. Push va deploy bajarilmadi.

### Ushbu davomiy sessiyada o‘zgargan fayllar

- `.env.example`
- `HANDOFF.md`
- `PROGRESS.md`
- `README.md`
- `TODO.md`
- `admin/index.html`
- `admin/panel.css`
- `admin/panel.js`
- `package-lock.json`
- `package.json`
- `public/assets/icons.svg`
- `public/base.css`
- `public/common.js`
- `public/index.html`
- `public/maps.js`
- `public/pwa.js`
- `public/shop.css`
- `public/shop.js`
- `public/sw.js`
- `server/admin.js`
- `server/assets.js`
- `server/backup.js`
- `server/check-balance.js`
- `server/db.js`
- `server/index.js`
- `server/migrate.js`
- `server/preview.js`
- `server/services/auth.js`
- `server/services/catalog.js`
- `server/services/customer.js`
- `server/services/devsms.js`
- `server/services/menu.js`
- `server/services/orders.js`
- `server/services/qr.js`
- `server/services/settings.js`
- `server/services/sms.js`
- `test/account-browser.js`
- `test/browser.js`
- `test/continuation.test.js`
- `test/fixture.js`

## Recovery update - 2026-12-29

- PASS: Restored isolated local preview with `npm.cmd run start:local` (`server/preview.js --mock --isolated`). It uses SQLite at `data/local-v30/menu.db`, clears `DATABASE_URL`, and serves `http://127.0.0.1:3240/` plus `/admin`. `/healthz` returned HTTP 200 and `{"ok":true}` after a clean restart.
- PASS: Targeted checkout and campaign browser flows completed after restart. `node test/fast-browser.js` passed remembered contact, delivery, pickup, coordinates and one order POST. `node test/v30-browser.js` passed checkout, tracking, promo, reorder, business, loyalty and combo assertions.
- PASS: `npm.cmd test` completed 37/37 with zero failures. No production database or Render configuration was changed.
- FIXED: Added `start:local` package script and changed browser transport errors to distinguish timeout from an unreachable server with Uzbek retry guidance.
- FIXED SOURCE: Android now attempts to render the bundled storefront when its Render origin is unavailable, then offers retry. API traffic remains HTTPS to the configured Render origin. This source change was not compiled because no JDK or Android SDK tools are installed in this environment.
- BLOCKED: The Android app source points to `https://qaroqchi-pizza-x9de.onrender.com`, not localhost. This environment resolves the host but TCP 443 is unreachable, so remote health and checkout could not be verified here. Device testing is unavailable.
- BLOCKED: No original signing keystore or password file was found in the project, neighboring project directories, Downloads, Desktop, Documents or user environment variables. No replacement key was generated.
- GIT: `git` executable is unavailable on PATH. Repository metadata shows branch `release/qaroqchi-pizza-v2` with `MERGE_HEAD` `28712917eb0a8fec4283407f434b1ee762f71b94` and `AUTO_MERGE` present. No reset, commit, push or destructive Git action was performed.
- UPDATE: Android offline fallback now retries the Render origin every 15 seconds while the bundled storefront is visible. It still needs JDK/Android SDK compilation and a device or emulator check.
