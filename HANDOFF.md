# 3.1.0 · Android 2.0.3 (7) · 2026-12-29

## 3.1 sinov versiyasi

Manba egasi yuborgan `10194de` arxividan olindi. Render’da 3.0 uchun `0c5aa99` ishga tushgan. Uning /healthz sarlavhalari saqlandi. 3.1 tarmog‘ida ishlayotganda jonli buyurtmalar, tariflar, Neon va Android yangilanishi o‘zgartirilmadi.

- [Android faylini tekshirish va tarqatish](RELEASE_NOTES.md)
- [Sinovlar va takrorlash tartibi](TEST_REPORT.md)
- [Mahalliy ishga tushirish](README.md)

## Xavfsiz o‘tish

1. 2.0.3 hali eski server bilan ishlaganda ism, familiya va telefon ilovada tekshiriladi. 3.0 serverida avvalgi API va tarif ishlaydi. Mijoz roziligi bilan doimiy saqlash mumkin. 3.1 serveriga o‘tilganda ro‘yxatdan o‘tish serverda majburiy. Eski telefon raqami bilan profil ochilmaydi. Buyurtmalarni ko‘chirish ixtiyoriy va qurilma cookie fayli bilan cheklangan.
2. Android telefonida 2.0.1 va mavjud bo‘lsa 2.0.2 ustidan yangilashni tekshiring. Egasi sinovdan so‘ng ilovani yangilashni o‘zi boshqaradi. Eski 2.0.1 yangi serverda ro‘yxatdan o‘ta olmaydi. Eski faol mijozlar o‘tmaguncha 3.1 ni jonli serverga chiqarmang.
3. Google Maps uchun Render’da GOOGLE_MAPS_BROWSER_KEY (Maps JavaScript va Places), GOOGLE_ROUTES_SERVER_KEY va GOOGLE_GEOCODING_SERVER_KEY kerak. SITE_URL sifatida jonli HTTPS origin ishlating. Server kalitlarini mijozga bermang. Demo kalit faqat ajratilgan development muhitida ishlaydi. Google hisobida billing o‘zgartirilmadi.
4. Stagingda 41.687210, 60.739834 dan tasdiqlangan manzilgacha DRIVE so‘rovi, narx va muddatni sinang. 80 000 so‘mlik chegara chegirmadan keyingi mahsulotlar summasiga qo‘llanadi. Amaldagi bazaviy tarif 0 so‘m. Yo‘l xatosini 0 metr deb hisoblamang.
5. Yangilashdan oldin yozuvlarni to‘xtatib, yangi himoyalangan zaxira va tiklashni tekshiring. Faqat 001–004 tarixiga aynan shu 005 ni qo‘llang. Boshqa tarmoqdagi 005 bilan aralashtirmang. Avval ajratilgan nusxada `npm run db:migrate` va `npm run db:check` ni bajaring.
6. 3.1 ishlab turganini /healthz, X-Qaroqchi-Revision, admin, menyu, marshrut va buyurtma sinovlari bilan tekshiring. 3.1 yangi ma’lumot yozishidan oldin serverni 0c5aa99 ga qaytarish mumkin. Yozuvlar boshlangan bo‘lsa, eski kodga qaytishdan oldin yozishni to‘xtating va yangi buyurtmalarni saqlab, mos tiklash rejasini tekshiring. Ishlayotgan bazani eski nusxa bilan ustidan yozmang.

Quyida 3.0 davridagi ma’lumotlar arxiv sifatida saqlangan.

# V3.0 handoff · 2026-12-29

## Completion checkpoint · 2026-12-29

- **PASS** Local checkout, cash orders, tracking, campaign lifecycle, both quota races, admin reports and access checks. SQLite 37/37, loopback PostgreSQL 37/37, Chrome 12/12 SQLite and 2/2 PostgreSQL. Build, lint, relay and restart passed. The disposable PostgreSQL cluster in qa/pg30 was stopped. The isolated SQLite preview remains at http://127.0.0.1:3240/ and http://127.0.0.1:3240/admin.
- **PARTIAL** Android update logic passed 9/9 offline JVM cases. The unsigned file passed AAPT, alignment, SHA-256 and 89 asset checks. Google Maps tiles and Places worked. Reverse geocoding returned REQUEST_DENIED.
- **BLOCKED** No original signing files, Android device or emulator, or Firebase configuration. Prior releases share a certificate. Signing compatibility of the new APK cannot be established until it is signed with the same key.
- **NOT TESTED** Device installation, Android foreground and background notifications, real SMS, remote APK download, human checkout time and field INP.
- **Inspection file** Qaroqchi-Pizza-v1.0.2-UNSIGNED.apk in the project root, com.qaroqchipizza.app, 1.0.2 (3), 2,289,282 bytes, SHA-256 177d329b8f7ec66ac7f01492b0467a6717f06339458595be1076c340282b1e86. Never publish this file. See [release instructions](RELEASE_NOTES.md).
- **Resume** Preserve the open merge and new files. No unresolved paths remain. Review the working tree together with the index. Continue with the signing environment and device QA when available. No remote changes were made.

**Local only.** The preview is [here](http://127.0.0.1:3240/) with [admin](http://127.0.0.1:3240/admin). Restart with `npm run preview:local`. Use the existing private local login settings. The preview has 32 visible products and no published campaign at verification. Fixture orders, promo codes, OTP and admin accounts live in separate test databases.

## Repository state

Work from `qaroqchi-pizza` inside the workspace. The original local branch had a pending merge of `2871291` into `1b216bc`. Nine conflict paths were resolved. The merge remains uncommitted and contains changes from both earlier branches. Review staged, unstaged and untracked files together. Include the new migration, Java helper, business modules, documentation and tests in any future authorized commit. Keep `qa`, `data`, private settings, uploads, signing material and binaries out of Git.

## Promo diagnosis and workflow

The existing model already supported codes, customer limits and scopes. The previous quota queries and counter treated cancelled redemptions as consumed. Public listing and announcement intent shared a flag. The old lookup did not have the cart context for a complete eligibility quote. Visibility and stale admin refreshes also made valid changes hard to see. The original merge broke client startup.

- The same `promo_codes` and `promo_redemptions` now serve admin, menu, quotes, receipts and reporting. A code identifier stays fixed on edit so old orders keep their meaning. Duplicate creates a separate paused code. Edit dates to extend, pause to stop and archive to retire. Check the preview, schedule and remaining quota before enabling anything.
- `public_announcement` controls discovery for compatibility. `announce` controls the message. SSE invalidates the menu and the client rechecks time boundaries. Dismissal is local to a device and revision. Foreground Android uses the bundled storefront. Background push is blocked.
- `POST /api/promo/quote` uses catalog prices, scope, dates, quotas and delivery cost. Product and category filters intersect. The minimum is based on the cart subtotal. Discounts apply to eligible items. Ranking uses net savings including changes to delivery fees. The selected code stays under customer control. No stacking is enabled.
- A quote reserves nothing. Final order creation rechecks conditions and writes the reservation, order, line snapshots and bonus debit in one transaction. Cancellation and full refund release the quota once and retain history. Lifetime campaign cards and date-filtered finance breakdowns use real order records. Guest eligibility uses normalized contact phone. See [security](SECURITY_REPORT.md).

## Business settings

- Configure the restaurant fee and free-delivery threshold for Beruniy. The text assumes the delivery area served by this restaurant. There is no boundary polygon check. The schedule can use existing settings, automatic weekdays with special dates, forced open or forced closed. Dates and sales boundaries use Asia/Tashkent.
- Configure sets as products containing non-bundle variants and quantities. The original amount comes from the components. Set the sale price and availability period. Missing, hidden or unavailable parts restrict orders. Historical variants and component descriptions support reorder review. Older records use the available size label when possible.
- Loyalty defaults off. An authenticated customer can opt to spend up to the configured percentage and balance. One bonus offsets one UZS. Cashback uses eligible food spend after discounts and bonus use, excluding delivery. Rules are captured at placement. Completion posts the grant once. Zero days means no expiry. Credits are spent oldest first. Reversing already spent rewards offsets future earnings. Manual adjustments need a reason.
- Set integer UZS costs on each selling variant including sets. Costs are captured at placement. Missing costs make profit an estimate. Record packaging, delivery and overhead separately without duplicating costs included in the variant. Revenue counts completed orders at the recorded final amount. Gross subtracts recorded product cost. Net subtracts recorded expenses once. Refunds are full administrative reversals with a reason, with retained product costs and no money transfer. Reports reflect current order status and use the status update timestamp for finance periods. A later refund can change a prior period. Keep accounting exports if closed-period reporting is required.
- Enable notification audio with a gesture and use the test button. The unread indicator and SSE continue independently of audio. WebView and browser background delivery depend on platform policy.

## Authorized release procedure

These are future operator instructions. No live steps were executed.

1. Review and finish the local merge after approval. Run `npm ci` with build dependencies, `npm run build`, `npm run lint` and the [test matrix](TEST_REPORT.md). Rehearse on an isolated copy. Check the business rules and Android endpoints before live use.
2. Configure production mode, HTTPS origin, PostgreSQL TLS connection and schema, private session secret, admin access, persistent uploads, and optional direct SSE listener through the service secret store. Inspect `.env.example`. Keep live messaging off until explicitly authorized. Use a restricted `GOOGLE_MAPS_BROWSER_KEY` and optional `GOOGLE_MAPS_MAP_ID`. Verify geocoding separately.
3. Only after explicit production authorization, confirm the intended existing database and schema using `npm run db:check`. Pause writes, take a provider snapshot and `npm run db:backup`, preserve uploads, and verify a restore into a separate empty `qaroqchi_restore_*` schema. Keep originals safe. Stop on any mismatch.
4. Run `npm run db:migrate` for the existing schema. Avoid import, seed or preview flags. The checksummed 004 migration adds promo metadata, bundle configuration, item costs and variants, bonus and refund fields, `bonus_ledger`, `expenses` and indexes. It reconciles historical cancelled usage, retaining redemption rows. Existing customer, order and product IDs are preserved. Inspect affected counts and migration versions 1 through 4. The release preflight rejects unexpected history.
5. Roll out the approved server and assets together using `npm start`. Check `/healthz`, menu, admin authorization, checkout, status stream, media and active update metadata. Validate changes on staging before enabling real campaigns, loyalty or releases. On failure stop writes, retain new records for reconciliation, and restore the prior app and verified data in a controlled recovery. Do not drop columns or rerun import.
6. Follow [Android release notes](RELEASE_NOTES.md) for signing and device checks. GitHub upload and manual activation require separate authorization.

---

## V2 archive

Historical notes follow. The V3 instructions above supersede the previous launch, deployment and test guidance.

# V2.8 · 2026-12-29

V2.7 128dfa3 asosida onboarding, saqlanadigan mehmon ma’lumotlari, ixcham savat, manzillar, Leaflet, GPS, buyurtma chekini tiklash, admin navigatsiyasi va Android 1.0.1 (2) qo‘shildi. Leaflet aktivlari npm run build vaqtida yaratiladi. Skrinshotlar qa/v28/ ichida. SQLite va ajratilgan PostgreSQL 29/29, relay, restart, zaxiradan tiklash, Chrome E2E, storefront, account, v26, v27, v28, resilience, recovery, latency o‘tdi. Neon qaroqchi 001–003 nazorat summalari tekshirildi. Yangi migratsiya kerak emas.

## Qolgan ishlar

- Render workspace tasdiqlangach mavjud qaroqchi-pizza-x9de xizmatiga tekshirilgan release/qaroqchi-pizza-v2 SHA ni qo‘lda deploy qiling. Live SHA, /healthz, /, /admin, /api/menu, /api/map-config, /api/app/update, ruxsatli admin sessiyasi va SSE ni tekshiring. Lokal admin parolini production uchun ishlatmang. Parolni o‘zgartirmang.
- Google Maps kaliti va Map ID production’da yo‘q. Billingni yoqmang. Leaflet lokal, OpenStreetMap plitkalari brauzer HTTP keshida. GPS va buyurtma testlari ajratilgan. Telefon va haqiqiy GPS sinovi qolgan.
- Android paket nomi com.qaroqchipizza.app. Asl Qaroqchi-Pizza-Signing.p12 va Qaroqchi-Pizza-Recovery.txt topilmadi. Yangi kalit yaratmang. V1.0.0 sertifikati SHA-256 e7e01e61b9e36d632e7bb1d6448f4a249e5a4b98c987051ac927654271b3df4f. Windows uchun npm ci, npm run build, JAVA_HOME, ANDROID_JAR, BUILD_TOOLS, KEYSTORE va faqat parolli xususiy PASS_FILE bilan node android/build-windows.js. --unsigned faqat tekshiruv uchun. Imzolangan Qaroqchi-Pizza-v1.0.1.apk hajmi, SHA-256, v2/v3, 1.0.0 ustiga ma’lumotlarni saqlagan holda o‘rnatish, orqaga tugmasi va bildirishnomalarni tekshiring. Ommaviy yangilanishni faollashtirmang.

---

# Qaroqchi Pizza V2.7

Admin boshqaruvi admin/manage.js va server/routes/management.js fayllarida, Android kodi android/ katalogida. Ishlab turgan serverda versiya va admin sessiyasini alohida tasdiqlang. [V2.7 qo‘llanmasi va sinovlar](V27.md)

---

# V2.6 · Topshirish

`release/qaroqchi-pizza-v2` tarmog‘i. Lokal ishga tushirish uchun [README](README.md) ga qarang. `public/shop.js` mijoz oqimini, `public/common.js` vaqt, SSE va dialoglarni, `admin/panel.js` tahrirlashni, `admin/operations.js` ro‘yxatlar va tahlilni, `admin/sound.js` ovoz navbatini boshqaradi. `server/services/events.js` hodisalarni tarqatadi. `reports.js` davr, diagramma va XLSX hisoblaydi.

Buyurtmaning `new` holati tasdiqlanmagan xabardir. Qabul, mijoz bekor qilishi yoki rad etish uni navbatdan oladi. Web Locks bitta profildagi faol oynaga signalni boshqarishni beradi. Mustaqil qurilmalar o‘z ovoz sozlamalariga ega. Uyqudagi telefon yoki yopiq brauzerda ovoz kafolatlanmaydi.

`qa/v26/` lokal tasvirlar va o‘lchovlarni saqlaydi. Ular Gitga qo‘shilmaydi. `npm.cmd run build` lokal signallarni ham qayta yaratadi. [Sinovlar](RELEASE_NOTES.md) va [tashqi ishlar](TODO.md)ni tekshiring.

---

## Tarixiy qaydlar

Quyida oldingi versiyalar saqlangan. V2.6 uchun yuqoridagi ko‘rsatmalar amal qiladi.

# Qaroqchi Pizza · V2.4

## V2.5 · 2026-12-28 lokal davomiy versiya

- Preview administrator qiymatlari mavjud loyiha `.env` faylidan o‘qiladi. `LOCAL_ADMIN_LOGIN`, `LOCAL_ADMIN_PASSWORD` va `GOOGLE_MAPS_DEMO_KEY` nomlari ishlatiladi. Maxfiy qiymatlar hech qachon logga yoki frontend bundle’ga yozilmaydi.
- Izolyatsiyalangan preview `data/local-v25/menu.db` va `data/local-v25/images/` dan foydalanadi. `DATABASE_URL` preview boshlanishida bo‘shatiladi, shuning uchun Neon’ga ulanmaydi.
- Mijoz kartalari desktopda gorizontal o‘lcham qatori va tanlangan narxni, telefonda ikki ustunli ixcham kartani ko‘rsatadi. To‘liq o‘lcham tanlash mavjud product bottom sheet ichida qoladi.
- `GOOGLE_MAPS_DEMO_KEY` berilsa Google Maps JavaScript API va Places autocomplete kech yuklanadi. Kalit yo‘q, xato yoki quota holatida qo‘lda manzil kiritish ishlaydi. GPS kechikkan javob bilan qo‘lda kiritilgan manzilni almashtirmaydi.
- Admin panelda mobil bottom navigation Buyurtmalar, Menyu va Sozlamalar ko‘rinishiga moslashtirildi. Mahsulot formasi ko‘rinish toggle’i, rasm previewsi va dinamik variant narxlarini saqlaydi.

Takroriy lokal buyruqlar

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd test
npm.cmd run e2e:storefront
npm.cmd run e2e
npm.cmd run e2e:account
npm.cmd run preview:local
```

V2.5 screenshotlari `qa/v25/` ichida. Bu papka Git ignore qoidasi bilan kuzatilmaydi.

## 2026-12-28 · Ajratilgan lokal versiya

Faol mijoz interfeysi Express orqali `public/index.html`, `shop.js`, `shop.css`, `common.js` va `maps.js` dan ochiladi. Ildizdagi `index.html` dizayn namunasi sifatida saqlandi. Asl ranglar, logotip, ikki qatorli brend, fotografik banner va och footer tiklandi. Asl hero tashqi rasmga tayangan. Mahalliy birinchi slaydda `banner.webp`, qolganlarida mavjud taom rasmlari ishlatiladi. Boshqaruv panelidagi bannerlar ustuvor.

### Xavfsiz ishga tushirish

Loyiha ichida Node 24+ bilan `npm.cmd run preview:local` ishlating. [Menyu](http://127.0.0.1:3240/), [admin](http://127.0.0.1:3240/admin) va [holat](http://127.0.0.1:3240/healthz) faqat shu kompyuterda ishlaydi. 3240 band bo‘lsa, avval aynan shu preview ishlayotganini tekshiring. Eski 3000 portidagi serverga tegmang.

- `--mock --isolated` rejimi `.env` ni o‘qimaydi. SQLite fayli, sessiya kaliti va yuklamalar Git hisobga olmaydigan `data/local-v24/` ichida. Baza qayta ishga tushirilganda saqlanadi.
- Faqat sinov ma’lumotlarini kiriting. SMS kodi ekranda ko‘rinadi, Telegram va jonli SMS o‘chiq. Sinov promokodi `PIZZA20`. Tashqi aloqa va yo‘nalish havolalari saqlangan. Lokal QA ularni ochmaydi.
- Doimiy preview uchun tayyor parol yo‘q. Shaxsiy lokal kirish kerak bo‘lsa, `npm.cmd run admin -- --preview --mock --isolated` orqali login va parolni terminalda kiriting. Sinovlar alohida, vaqtinchalik administrator bilan ishlaydi.
- Ushbu bosqichda eski ishga tushirish, jonli SMS, migratsiya va hosting yo‘riqnomalaridan foydalanmang.

### Katalog va buyurtma

Kartochka, batafsil oyna va savat bir xil katalog o‘lchami ID sini ishlatadi. O‘lcham o‘zgarsa yangi variant uchun miqdor chiqadi. Aksiya birinchi mahsulot qatoridan keyin ko‘rinadi. Bitta variantga 50 dona chegarasi saqlanadi. Server narx, aksiya, jami va takroriy yuborish kalitini tekshiradi. Narxi yo‘q ikkita ichimlik bo‘yicha V2.3 server filtri saqlandi. Boshqa ochiq narxsiz mahsulotlar uchun telefon orqali so‘rash mavjud.

### Manzil xizmatlari

`POST /api/places` uch amalni qabul qiladi. `suggest` va `forward` uchun `q` matni, `reverse` uchun `coords` massivida avval uzunlik, keyin kenglik yuboriladi. Brauzer 300 ms kutadi, oldingi so‘rovni bekor qiladi. Qo‘lda yozilgan manzilni teskari qidiruv almashtirmaydi.

- Lokal rejimda «Sinov» yoki «Namuna» deb qidiring. Nuqtalar, yo‘l chizmasi va natijalar shartli. Ularni yetkazishda ishlatmang. Haqiqiy ko‘chalar va xarita plitalari sinovda yuklanmaydi.
- Jonli qidiruv uchun avtomatik takliflarga ruxsat beruvchi, operator boshqaradigan Photon-mos HTTPS xizmat kerak. Server tomonida `GEOCODER_URL` asosiy manzilini va talab qilinsa `GEOCODER_TOKEN` Bearer sirini saqlash ko‘zda tutilgan. Adapter faqat production rejimida sozlangan xizmatga `/api` va `/reverse` so‘rovlarini yuboradi. Natija GeoJSON Point bo‘lishi kerak. Qidiruv markazi restoran sozlamasidan olinadi. Tarif, qamrov, manba ko‘rsatish va mijoz manzillarini qayta ishlash shartlari xizmat tanlangach tekshiriladi. Hech qanday tashqi xizmat sozlanmadi.
- Yandex brauzer SDK kaliti alohida va ruxsatli domen bilan cheklanishi kerak. OpenFreeMap va MapLibre plitalari qidiruvni ta’minlamaydi. Xizmat bo‘lmasa manzilni yozib buyurtma berish mumkin.

### Sinovlarni takrorlash

PowerShell ichida `$env:QP_TEST_PG='0'` o‘rnating. So‘ng `npm.cmd run build`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run e2e`, `npm.cmd run e2e:account`, `npm.cmd run e2e:storefront`, `node test/resilience.js`, `node test/recovery.js` va `node test/verify-menu.js ../.cache/menu.html` ishlaydi. Oxirgi buyruq mavjud lokal HTML nusxasiga tayanadi.

`qa/v24/index.html` lokal galereyada V2.3 va V2.4 holatlarini yonma-yon ko‘rsatadi. `qa/v24/before` va `qa/v24/after` ichida 18 tadan ekran bor. Eski versiyada qidiruv va to‘liq ekran bo‘lmagani sababli 11–12 rasmlar o‘sha paytdagi manzil oynasini ko‘rsatadi. `screens` ichida 13 o‘lcham saqlangan. `before.png` va `after.png` umumiy ko‘rinishlar. QA fayllari Gitga kirmaydi.

## Oldingi bosqichlar

## V2.3 · Neon va Render Free

Neon PostgreSQL migratsiyasi tugadi. Asosiy sxema `qaroqchi`, alohida preview nusxasi `qaroqchi_preview`. Asl SQLite fayllari saqlangan. [Tiklash](NEON_MIGRATION.md) va [Render muhiti](DEPLOYMENT.md). Lokal preview PostgreSQL bilan sinxronlashmaydi. Avvalgi mahalliy ko‘rsatmalar quyida.

**Qolgan ishlar.** Deploy qilinmagan. Egasi birinchi adminni yaratishi, yangi sessiya sirini va HTTPS domenini sozlashi, proksi, QR, xaritalar, telefon ovozi va tashqi zaxiralarni tekshirishi kerak. Render Free uyquga ketadi. SMS o‘chiq qolsin. Haqiqiy jo‘natish faqat egasining alohida sinovi uchun. Mahalliy namuna sirini ishlab chiqarishga ko‘chirmang.

## 2026-12-28 · Mahalliy preview

V2.3 reliz tarmog‘i `release/qaroqchi-pizza-v2`. [Reliz qaydlari](RELEASE_NOTES.md), [Render sozlamalari](DEPLOYMENT.md) va [Neon migratsiyasi](NEON_MIGRATION.md). Asl muhit fayli va bazalarni Git orqali tarqatmang.

[Sayt](http://localhost:3000/), [admin](http://localhost:3000/admin) va [server holati](http://localhost:3000/healthz) uchun `npm.cmd run preview` ishlating. Faqat haqiqiy SMS sinovi kerak bo‘lsa, `npm.cmd run preview:devsms` rejimini tanlang. Bir paytda bitta server ishlasin. Port band bo‘lsa avval egasini aniqlang.

### Bir martalik SMS sinovi

1. `npm.cmd run sms:balance` orqali [DevSMS V1](https://devsms.uz/docs/api?lang=uz) balansini o‘qish muvaffaqiyatli bo‘ldi. Avtomatik SMS yuborilmadi. `GET /api/customer/me` javobidagi `manualSms.available` qiymati tekshiruv paytida `true` edi. Bu mahalliy limit holati. Operatorning yuborish ruxsati va yetkazishni egasi qo‘lda tekshiradi.
2. [Mijoz saytida](http://localhost:3000/) **Kirish** yoki telefonda **Profil** ni oching. +998 raqamni tekshiring. Yangi mijoz ismini ham kiritsin. Ro‘yxatdan o‘tish uchun 3-shablon, mavjud mijozga kirish uchun 4-shablon avtomatik tanlanadi. Bitta sinovda faqat bittasini tekshirish mumkin.
3. **SMS kod yuborish** ni bir marta bosing. Shu oynada olti xonali kodni 180 soniya ichida kiriting va **Tasdiqlash** ni bosing. Besh marta xato kiritilsa, kod bloklanadi. Umumiy kutish vaqti 60 soniya, lekin ushbu previewda butun 214 so‘mlik limit birinchi urinishda band qilinadi. Bu operator tarifi emas. Vaqt tugasa ham ikkinchi SMS so‘ramang.
4. Operator hisobotini va balansni solishtiring. Tarmoq javobi yo‘qolsa ham `sms_reservations` saqlanadi. Limitni chetlab o‘tish uchun bazani almashtirmang. Token, telefon yoki kodni hisobotga yozmang.

Yandex uchun `localhost` ishlating. `127.0.0.1` orqali SDK 403 qaytardi va OpenFreeMap ishga tushdi. Ikki manzil brauzerda alohida sessiyalarga ega. Yandex raster rejimi va OpenFreeMap vektor plitalari Chrome’da tekshirildi.

Admin hisobi kerak bo‘lsa egasi `npm.cmd run admin -- --preview` orqali shaxsiy parol bilan hisob yaratadi. Panel alohida vaqtinchalik bazada tekshirildi.

V2.3 dagi manzil, promo, QR, fikrlar, shaxsiy kabinet, SMS va alohida mock rejimi [README.md](README.md) da. [PROGRESS.md](PROGRESS.md) tekshiruvlar va [TODO.md](TODO.md) ochiq masalalarni ko‘rsatadi.

## V2.0 tarixiy qaydlar

**2026-12-27 · Mahalliy ish holati.** Keyingi sessiyaning vazifasi mijoz sayti va restoran boshqaruv paneli dizaynini yaxshilash. Ikkala interfeys ham ishlaydi. Mavjud buyurtma jarayoni, API, ma’lumotlar, logotip, ovozli bildirishnomalar va sinovlarni saqlang. Foydalanuvchi push va deploy qilmaslikni so‘ragan.

## Ishni boshlash

Buyruqlarni loyiha papkasida bajaring.

1. [Mijoz sahifasi](http://127.0.0.1:3000/) va [admin paneli](http://127.0.0.1:3000/admin) manzillarini oching. [Server holati](http://127.0.0.1:3000/healthz) ishlasa, ikkinchi serverni ishga tushirish kerak emas. Sessiya tugagach jarayon to‘xtashi mumkin.
2. Server ishlamasa, PowerShell terminalida quyidagilarni bajaring.

```powershell
node --version
npm.cmd run preview
```

Node.js 24+ kerak. Ish joyida Node 26.15.0 va paketlar mavjud. Yangi nusxada paketlar bo‘lmasa, previewdan oldin `npm.cmd ci` va `npm.cmd run build` bajaring. Frontend statik fayllardan ishlaydi. CSS va JavaScript o‘zgarishlarini brauzerni yangilab ko‘ring. Server kodi o‘zgarsa, preview jarayonini qayta boshlang.

3. Admin hisobi kerak bo‘lsa, ilova papkasidagi boshqa terminalda `npm.cmd run admin -- --preview` bajaring. Login 3–40 belgidan iborat bo‘ladi. Lotin harflari, raqamlar, nuqta, pastki chiziq va chiziqcha mumkin. Yangi noyob parol 12–256 belgi bo‘lsin. Parol kiritish yashirin. Standart parol yo‘q. Mavjud hisobni almashtirmang. Avtomatik sinov o‘z vaqtinchalik hisobini yaratadi.
4. Admin panelida **Ovozni yoqish** tugmasini bosing. Qo‘ng‘iroq belgisidan sinov signalini tekshiring. Buyurtma oqimini tekshirish uchun mijozni boshqa brauzer kontekstida oching. Faqat sinov ma’lumotlarini ishlating.

## Fayllar va ma’lumotlarni saqlash

- Mahalliy [boshlang‘ich nusxa](../.cache/qaroqchi-ui-baseline-20261227.zip) ilova kodi, statik resurslar, sinovlar, hujjatlar va tanlangan QA rasmlarini saqlaydi. Tiklash zarur bo‘lsa, alohida bo‘sh papkada ochib solishtiring. Unda `.env`, SQLite fayllari, foydalanuvchi yuklamalari yoki `node_modules` yo‘q. Nusxani tarqatmang.
- `server/preview.js` portni 3000, bazani `data/preview.db` qilib belgilaydi va Telegramni o‘chiradi. Preview bazasi qayta ishga tushganda saqlanadi. Yangi previewda restoran kun-u tun ochiq, yetkazish bepul. UI sinovida mavjud yuklamalarga tegmang. Preview va asosiy ilova odatda bir xil `server/uploads` papkasini ishlatadi.
- `npm.cmd start`, `npm.cmd run dev`, `npm.cmd run seed` va `npm.cmd run admin` asosiy konfiguratsiyaga murojaat qiladi. Asosiy baza standarti `data/qaroqchi.db`. UI ishlari uchun preview yetarli. Asl `.env`, baza, WAL/SHM fayllari va foydalanuvchi rasmlarini saqlang.
- SQLite zaxirasi uchun previewda `npm.cmd run backup -- --preview`, asosiy bazada `npm.cmd run backup` ishlatiladi. Yuklangan rasmlar alohida saqlanadi. Asl baza migratsiyasi faqat nusxada sinalgan. Eski bazada yetkazish narxi 15 000 so‘m, rasmiy menyuda bepul. Ishga chiqarishdan oldin egasi narx, ish vaqti va eski promokodlarni tekshirishi kerak.

## Arxitektura

| Qism | Fayllar va vazifa |
|---|---|
| Mijoz | `public/index.html`, `public/shop.js`, `public/shop.css`. Banner, tavsiyalar, menyu, mahsulot oynasi, savat, checkout va kuzatuv. |
| Umumiy UI | `public/base.css` ranglar, Manrope, tugmalar, shakllar, dialog va moslashuv. `public/common.js` API, SVG, matnni xavfsiz chiqarish, dialoglar, SSE va holat yorliqlari. Ikkala sahifaga ta’sir qiladi. |
| Admin | `admin/index.html`, `admin/panel.js`, `admin/panel.css`. Kirish, statistika, buyurtmalar, katalog, aksiyalar va sozlamalar. `admin/sound.js` ovozni boshqaradi. |
| Server | `server/index.js` Express 4, Helmet, tezlik cheklovi, so‘rov tekshiruvlari, statik fayllar va SSE. `server/routes/` menyu va promokod tekshiruvi. |
| Baza | `server/db.js` Node SQLite, WAL, tashqi kalitlar, parametrli so‘rovlar va tranzaksiyalar. `server/migrate.js` bir martalik `platform_v2` hamda `official_2026` o‘zgarishlarini qo‘llaydi. `server/seed.js` eski namunalarni aniqlaydi. |
| Xizmatlar | `server/services/` ichida `auth.js`, `orders.js`, `menu.js`, `catalog.js`, `settings.js`, `telegram.js`. `server/admin.js` hisob, `server/backup.js` zaxira yaratadi. |
| Resurslar | `server/assets.js` mahalliy shrift, Lucide SVG va logotipni tayyorlaydi, WebP fayllarini tekshiradi. Yangi ikonka kerak bo‘lsa, ro‘yxatga qo‘shing va build bajaring. |

Frontend oddiy HTML, CSS va JavaScript. Komponentlar shablon satrlari bilan qayta chiziladi. UI ishlarini avval tegishli CSS faylidan boshlang. Tuzilmani o‘zgartirishda `data-act`, maydonlarning `name` qiymatlari, IDlar, dialog, skriptlar tartibi va Playwright selektorlarini birgalikda tekshiring. Dinamik matnlarni `esc()` orqali chiqaring.

### API va muhim qoidalar

- Mijoz uchun `GET /api/menu`, `GET /api/promo/:code`, `GET/POST /api/orders`, `POST /api/orders/:id/cancel` va `GET /api/events` mavjud. Mehmonning `qp_guest` cookie qiymati buyurtma egaligini belgilaydi. Cookie o‘chirilsa, avvalgi buyurtmalar ko‘rinmaydi.
- Admin uchun `/api/admin/` ostida `login`, `logout`, `orders`, `orders/:id`, `catalog`, `settings`, `upload` va `events` ishlaydi. Parol scrypt bilan xeshlanadi. `qp_admin` HttpOnly, SameSite=Strict, 12 soatlik sessiya. Productionda Secure yoqiladi. Kirish sahifasi ommaviy, ma’lumotlar va boshqaruv API orqali himoyalangan.
- Buyurtma serverda mahsulot, o‘lcham, mavjudlik, narx, miqdor, chegirma, yetkazish va jami bo‘yicha qayta tekshiriladi. Pullar butun so‘mda. SQLite tranzaksiyasi buyurtma va tarkib nusxalarini saqlaydi. `owner + request_key` va so‘rov xeshi takroriy urinishni nazorat qiladi. Server tasdiqlamaguncha savatni bo‘shatmang.
- Holatlar `new → accepted → preparing → ready → delivering → done`. Olib ketishda `delivering` o‘tkazib yuboriladi. `ready` bazada `preparing` va `ready=1` bilan ifodalanadi. Mijoz faqat yangi buyurtmani bekor qiladi. Xodim bekor qilish sababini kiritadi. Restoran yopilganda amaldagi buyurtmalar yakunlanadi.
- SSE yangilanishni bildiradi, mijozlar API orqali yangi ma’lumotni oladi. Qayta ulanish va 12 soniyalik zaxira so‘rovi bor. SSE ulanishlari bitta Node jarayoni xotirasida. Statistika brauzerda haqiqiy buyurtmalardan hisoblanadi. Toshkent vaqti UTC+05, tushum yakunlangan vaqtga bog‘liq.

## Ishlayotgan funksiyalar

**Mijoz.** Manzil tanlash, barcha toifalar bo‘yicha qidiruv, sevimlilar, bannerlar, «Kapitan tanlovi», haqiqiy savdoga asoslangan ommabop taomlar, mahsulot tafsilotlari va qo‘shimchalar bor. Turli o‘lchamlar savatda alohida turadi. Sevimlilar, tanlangan o‘lcham va savat `qaroqchi-` prefiksli localStorage kalitlarida saqlanadi. Checkout maydonlari sahifa xotirasida bo‘lib, miqdor o‘zgarganda saqlanadi. Mehmon buyurtmasi, naqd to‘lov, yetkazish yoki olib ketish, ixtiyoriy GPS, izoh, promokod va jonli kuzatuv ishlaydi.

**Admin.** Bosh sahifada tushum, buyurtma ko‘rsatkichlari, kunlik va haftalik grafiklar, ommabop taomlar va oxirgi buyurtmalar bor. Buyurtmalarni qidirish, filtrlash, vaqt, telefon, xarita, tarkib va bosqichlarni boshqarish mumkin. Menyuda mahsulot qo‘shish, tahrirlash, arxivlash, tiklash, toifalar, tarkib, o‘lcham narxlari va tavsiyalar boshqariladi. Sharp JPG, PNG va WebP rasmlarini 6 MB gacha qabul qilib, WebP ga aylantiradi.

**Restoran.** Stop-list 30 daqiqa, 1 soat, kun oxiri, ertangi ochilish yoki qo‘lda yoqishgacha ishlaydi. Tanaffus, tig‘iz vaqtdagi qo‘shimcha daqiqalar va stop-list muddatlari so‘rov vaqtida hisoblanadi. Umumiy kundalik jadval, ochish/yopish, yetkazish, olib ketish, haq, bepul yetkazish chegarasi, aloqa, ijtimoiy havolalar, promokodlar va sakkiztagacha banner sozlanadi.

**Ovoz.** Faqat tizimga kirgan adminda ishlaydi. Yangi buyurtma uchun darhol, kutilayotgan buyurtmalar qolsa taxminan 15 soniyada qayta chalinadi. Web Locks, BroadcastChannel va mahalliy xotira bitta brauzer profilidagi oynalarni muvofiqlashtiradi. Boshqa qurilmalar mustaqil ishlaydi. Banner, hisoblagich, tab sarlavhasi, ovoz balandligi, ovozni o‘chirish, sinash, bloklanganda qayta urinish va chiqishda to‘xtashni saqlang.

## UI/UX uchun manbalar va ochiq masalalar

- Asl `public/assets/logo-1.png` saqlangan. `logo.webp` uning yengil nusxasi. `banner.webp` va `food/0.webp` dan `food/33.webp` gacha bo‘lgan tasvirlar ImageGen orqali yaratilgan. Haqiqiy restoran fotosuratlari keyinchalik almashtirilishi mumkin.
- `Qaroqchi-Brief`, `Qaroqchi-Codex.zip`, `MASTER-PROMPT.md` va beshta dizayn rasmi avvalgi bosqichda topilmadi. Yangi sessiyada kelgan bo‘lsa, qayta tekshiring. Asl vizual namunalar bilan moslik tasdiqlanmagan.
- Matnlar o‘zbek lotin yozuvida. Ranglar `#C81022`, `#950F1D`, `#FFBE19`, `#FFFAF3`, `#FFFFFF`, `#171717`. Taomlar asosiy e’tiborda bo‘lsin. Mobil pastki navigatsiya, desktop savat paneli, klaviatura fokusi, dialog yopilishi va kichik ekranlarda tugmalarni tekshiring. Mobil adminda aksiyalar hozir beshinchi tugma sifatida ko‘rinadi. To‘rt asosiy tugmali dizaynga o‘tilsa, aksiyalarga kirish saqlansin.
- [Rasmiy menyu](https://qaroqchipizzamenyu.netlify.app/) mahalliy `../.cache/menu.html` bilan tekshirilgan. [Eski sayt](https://qaroqchipizza.netlify.app/) ma’lumot uchun. `server/menu.json` boshlang‘ich import manbasi. Migratsiyadan keyin baza boshqaradi. JSON tahriri mavjud bazaga avtomatik tatbiq etilmaydi.
- 7 toifa va 34 mahsulot bor. 12 pitsa, 3 doner, 2 burger, 3 hot dog, 5 lavash, 3 qo‘shimcha, 6 ichimlik. 68 narx tasdiqlangan. Pitsalar 25/35/40/48 cm uchun 45 000/80 000/100 000/120 000 so‘m. Gazli va energetik ichimlik guruhlari narxsiz, telefon orqali so‘raladi. Uydirma narx, reyting yoki chegirma qo‘shmang.
- `audio/new-order.mp3` yoki `public/audio/new-order.mp3` topilmagani sabab Web Audio ikki signalli zaxira ishlaydi. Jismoniy karnay, yopiq brauzer, OS uyqu rejimi hamda haqiqiy telefonlarda ovoz tasdiqlanmagan.
- Telegram serverda `TELEGRAM_BOT_TOKEN` va `TELEGRAM_CHAT_ID` orqali sozlanadi. Faqat mahalliy mock sinalgan. Ruxsatsiz haqiqiy xabar yubormang. Telegram xatosi saqlangan buyurtmani bekor qilmaydi. Qayta yuborish navbati yo‘q.
- Hozir naqd to‘lov va bitta jarayonli mahalliy server ishlaydi. Katta tarixda admin barcha yozuvlarni qayta oladi. Kelgusida sahifalash va serverda statistikani hisoblashni ko‘rib chiqish mumkin. Production uchun HTTPS, proksi, SSE buferlash, doimiy disk, zaxira va maxfiylikni alohida tekshirish kerak. Joylashtirish ushbu topshiriqqa kirmaydi.

## Qayta tekshirish

Asosiy rasmlar — [mijoz mobil](qa/customer-390.png), [mijoz desktop](qa/customer-1366.png), [admin mobil](qa/admin-390.png), [admin desktop](qa/admin-1366.png), [mahsulot](qa/product-mobile.png), [savat](qa/cart-mobile.png), [kuzatuv](qa/tracking-mobile.png), [buyurtmalar](qa/orders-mobile.png). E2E test bir xil nomdagi rasmlarni yangilaydi. Eski ko‘rinishni taqqoslash uchun mahalliy ZIP nusxasidan foydalaning.

```powershell
npm.cmd test
npm.cmd run e2e
node test/recovery.js
node test/verify-menu.js ../.cache/menu.html
npm.cmd run lint
npm.cmd run build
```

`test/fixture.js` vaqtinchalik bazalar va yuklamalarni `qa/isolated-*` ichida yaratadi, Telegramni o‘chiradi, tasodifiy port va maxsus test adminidan foydalanadi. Playwright odatda mahalliy Chrome bilan ishlaydi. `npm.cmd run lint` Prettier formatini tekshiradi. Alohida TypeScript tekshiruvi yo‘q.

**Oldingi to‘liq sinov natijalari.** API 9/9, Chrome E2E, recovery, rasmiy menyu solishtiruvi, format, JS sintaksisi va build o‘tgan. Tekshirilgan kengliklar 320, 360, 390, 430, 768, 1024, 1366, 1440 va 1920 px. Ikki admin oynasida birinchi signal 86 ms, takrorlanish 15 031 ms, qabuldan keyin 15,7 soniya jimlik kuzatilgan. Ikki buyurtmadan biri rad etilganda eslatma davom etgan, qolganini mijoz bekor qilgach to‘xtagan. SSE uzilganda zaxira yangilanish 10 933 ms bo‘lgan. Bu o‘lchovlar test muhitiga tegishli.

**Topshirish tekshiruvi.** Mijoz, admin kirish sahifasi, health va menyu HTTP 200, katalog 34 ta mahsulot, sessiyasiz admin buyurtmalari HTTP 401. Hujjatlash vaqtida to‘liq E2E qayta bajarilmadi. Qo‘shimcha ma’lumotlar [README.md](README.md) va [PROGRESS.md](PROGRESS.md) ichida.

## 2026-12-28 V2.0 davomiy sessiya holati

Premium customer homepage yangilandi. Hero endi to‘rtta lokal food backgroundli cinematic
carousel, stationary Uzbek CTA, accessibility label, autoplay pause va mobile swipe bilan
ishlaydi. Hero ostida category card rail, keyin Kapitan tanlovi, promo/service section,
menu va light footer chiqadi. Footer to‘rt ustunli, social/phone/hours/location va dinamik
copyright year bilan ishlaydi.

Customer API’da narxsiz ikki ichimlik guruhi yashiriladi. Ularning database va admin
katalog yozuvlari saqlanadi. PWA uchun `public/manifest.webmanifest`, `public/sw.js`,
`public/pwa.js` qo‘shildi. Service worker faqat public static assetlarni cache qiladi.

Tekshiruv natijasi `npm.cmd test` 9/9, `npm.cmd run e2e` PASS, `npm.cmd run build` PASS.
Mahalliy preview `http://127.0.0.1:3000/`, admin `http://127.0.0.1:3000/admin`.
Keyingi sessiya `TODO.md` dagi xarita, Telegram, combo, QR, feedback, production hosting
va authentic photography ishlaridan davom etadi.

## Release ma’lumotlari

- Branch: `release/qaroqchi-pizza-v2`
- Commit: `8d516c0847e09e4306ed7c2cef0836bef3ead195`
- Remote: `https://github.com/mirzobek1204/qaroqchi_pizza_menu/tree/release/qaroqchi-pizza-v2`
- PR uchun GitHub taklif qilgan manzil: `https://github.com/mirzobek1204/qaroqchi_pizza_menu/pull/new/release/qaroqchi-pizza-v2`
- `gh` CLI bu muhitda o‘rnatilmagani sabab PR avtomatik yaratilmagan.

## V2.3 boshlang‘ich topshiruv

Oldingi xarita, shrift, aksiya va SMS ishlari mahalliy holatdan davom ettirildi. Eskiz ixtiyoriy. Joriy DevSMS va sinov tartibi yuqorida.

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
