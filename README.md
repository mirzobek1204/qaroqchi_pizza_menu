# 3.1.0 · Android 2.0.3 (7) · 2026-12-29

[Joriy holat va ishga tushirish](HANDOFF.md). Node 24+, `npm.cmd run build`, `npm.cmd run preview:local`. Izolyatsiyalangan preview Google demo kalitini ishlatadi. Production uchun alohida brauzer va server kalitlari zarur.

Restoran 41.687210, 60.739834. Yo‘l haqi avtomobil yo‘lining butun metrlariga asoslanadi. Asosiy haq va kilometr narxini admin belgilaydi. Masofa oralig‘ining yuqori chegarasi kiradi. Taqiqlangan oraliq va maksimal masofa hatto bepul buyurtmaga ham amal qiladi. Butun hisob oxirida berilgan so‘m qadamiga yuqoriga yaxlitlanadi. Mahsulotlar summasi promodan keyin, bonus sarfi va yetkazishdan oldin 80 000 so‘mga yetsa yetkazish bepul. Kilometr narxi kiritilmaguncha 0. Narx tasdig‘i besh daqiqa amal qiladi. Route xatosida manzilni tuzating yoki olib ketishni tanlang.
---

# Qaroqchi Pizza V3.0

The existing Express application serves the Uzbek storefront, admin panel and API. PostgreSQL is the release database. The Java Android app bundles the customer frontend and connects to the API. Checkout accepts cash only.

## Isolated Windows preview

Use Node 24 or later. Run from the directory containing this README. Supply `LOCAL_ADMIN_LOGIN` and `LOCAL_ADMIN_PASSWORD` privately via the environment or ignored `.env`. Keep the local data directory private.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run preview:local
```

Open [the menu](http://127.0.0.1:3240/) or [admin](http://127.0.0.1:3240/admin). This command uses SQLite under `data/local-v30` with a local session secret and mock SMS. It clears PostgreSQL, Telegram and live SMS settings. Do not substitute a normal service launch for isolated testing.

## Using V3

- Customers can open the cart, choose or type a promotion, select pickup or a saved delivery address, review the payable total and confirm once. The receipt opens automatically. History offers reorder with a fresh availability and price check.
- In **Promokodlar**, create a draft, preview it and check its eligibility, dates and limits. Publication and customer announcements have independent switches. A private code requires exact entry. Campaign dates use Asia/Tashkent. One code applies per order.
- In **Moliya va jadval**, configure variant costs, manual expenses, the weekly and special calendar, bonus policy and adjustments. Loyalty needs explicit configuration. Menu products can be configured as sets using existing variants. Admin sound may require a user gesture.
- Check `.env.example` for environment names. The demo Maps key is development-only. Restrict the public browser key by allowed origins and APIs. Manual address entry remains available.
- `npm.cmd test` runs isolated regression tests. `npm.cmd run e2e:v30` and `npm.cmd run e2e:promo` use browser fixtures. See [verification](TEST_REPORT.md) and [benchmarks](PERFORMANCE_REPORT.md).

Read [handoff and migration instructions](HANDOFF.md), [security limits](SECURITY_REPORT.md), [changes](CHANGELOG.md) and [release blockers](TODO.md) before any release. The local APK is unsigned and unsuitable for installation.

---

## V2 archive

Historical notes follow. The V3 instructions above supersede the previous launch, deployment and test guidance.

# Qaroqchi Pizza V2.8

Node 24 bilan `npm ci`, `npm run build`, `npm run preview:local`. Yangi testlar uchun `npm run e2e:v28` va `node test/performance.js`. [Reliz holati va Android 1.0.1](HANDOFF.md).

---

# Qaroqchi Pizza V2.7

Mijoz sayti, veb-admin va Android 1.0.0. Ishga tushirishdan avval baza versiyasini tekshiring. [V2.7 qo‘llanmasi va sinovlar](V27.md)

---

# Qaroqchi Pizza V2.6

[Reliz va tekshiruvlar](RELEASE_NOTES.md) · [Keyingi ishlar](TODO.md) · [Server sozlamalari](DEPLOYMENT.md) · [PostgreSQL](NEON_MIGRATION.md)

### Lokal ishga tushirish

Node.js 24 yoki yangiroq, npm va Chrome kerak. Lokal `.env` fayliga `LOCAL_ADMIN_LOGIN` va kamida 12 belgili `LOCAL_ADMIN_PASSWORD` kiriting. Uni Gitga qo‘shmang.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run preview:local
```

[Menyu](http://127.0.0.1:3240/) · [Admin](http://127.0.0.1:3240/admin) · [Holat](http://127.0.0.1:3240/healthz). Preview `data/local-v25/menu.db` va soxta OTP bilan ishlaydi. Telegram va pulli SMS o‘chirilgan. Eski lokal ma’lumotlar saqlanadi.

### Ish tartibi

- Sozlamalarda ish vaqti, avtomatik jadval, tanaffus, qo‘lda to‘xtatish, telefonlar, manzil, bepul yetkazish, minimal summa va taxminiy daqiqalar boshqariladi. Jadval berilmaganida qo‘lda qabul qilish amal qiladi. Tun yarmidan o‘tadigan smena va bir xil boshlanish/tugash vaqti (24 soat) qo‘llanadi.
- Admin panelida `Ovozni yoqish`, keyin `Ovozni sinash` tugmasini bosing. Yangi profil uchun 100%, uchta mahalliy WAV, ixtiyoriy `audio/new-order.mp3`, sukut va 0–100% daraja brauzer profilida saqlanadi. Qurilmaning joriy audio chiqishi ishlatiladi. `Buyurtmani qabul qilish` buyurtmani `accepted` holatiga o‘tkazadi. Boshqa yangi buyurtmalar qolsa bitta signal har 3 soniyada davom etadi.
- Hisobotlarda sanani tanlab Excel faylini yuklab oling. Shaxsiy ma’lumotli fayllarni faqat vakolatli xodimlarga bering. Savdo buyurtma yakunlangan vaqtga bog‘langan. To‘lov tasdig‘i va foyda hisoblanmaydi.
- Google uchun `GOOGLE_MAPS_BROWSER_KEY` va `GOOGLE_MAPS_MAP_ID` ishlatiladi. `GOOGLE_MAPS_DEMO_KEY` faqat development uchun. Kalit bo‘lmasa qo‘lda manzil kiriting. Google Geocoding uchun billing talab etildi.

### Sinov

`npm.cmd run lint` va `npm.cmd test` dan keyin `npm.cmd run` bilan `e2e`, `e2e:account`, `e2e:storefront`, `e2e:v26`, `e2e:recovery`, `e2e:resilience`, `e2e:latency` skriptlarini ishga tushiring. Lokal PostgreSQL va `test:relay` tartibi [migratsiya qo‘llanmasida](NEON_MIGRATION.md).

---

## Tarixiy qaydlar

Quyida oldingi versiyalar saqlangan. V2.6 uchun yuqoridagi ko‘rsatmalar amal qiladi.

# Qaroqchi Pizza V2.4

## V2.5 lokal yangilanishi

V2.5 faqat lokal preview uchun tayyorlangan. `npm.cmd run preview:local` `.env` dan `LOCAL_ADMIN_LOGIN`, `LOCAL_ADMIN_PASSWORD` va ixtiyoriy `GOOGLE_MAPS_DEMO_KEY` ni o‘qiydi. Baza majburan `data/local-v25/menu.db` SQLite fayliga yoziladi, `DATABASE_URL` esa preview ichida bo‘shatiladi. Production, Render, Netlify va Neon bu rejimdan foydalanmaydi.

`.env` mavjud bo‘lmasa, avval `.env.example` dan nusxa oling. Admin paroli kamida 12 belgidan iborat bo‘lsin. Server qayta ishga tushganda muhit administratori xeshi xavfsiz yangilanadi va uning eski sessiyalari tugatiladi. Qiymatlar frontend bundle yoki logga chiqarilmaydi.

V2.5 katalog kartalarida desktop uchun gorizontal o‘lcham tanlash, telefon uchun ixcham ikki ustunli kartalar va pastki tanlash oynasi mavjud. Admin menyusida `Menyuda ko‘rsatish`, rasm previewsi, o‘lcham/narx satrlari va yangi buyurtmalar uchun tezkor `+ Taom qo‘shish` oqimi mavjud. Google Maps kaliti bo‘lsa xarita kech yuklanadi va Places autocomplete ishlaydi. Kalit bo‘lmasa qo‘lda manzil kiritish fallbacki ishlaydi.

Ishga tushirish

```powershell
npm.cmd run build
npm.cmd run preview:local
```

Manzillar `http://127.0.0.1:3240/`, `http://127.0.0.1:3240/admin` va `http://127.0.0.1:3240/healthz`.

## Ajratilgan lokal preview

`npm.cmd run preview:local` orqali [menyu](http://127.0.0.1:3240/) va [admin panelini](http://127.0.0.1:3240/admin) oching. Bu rejim `.env` ni o‘qimaydi, SQLite bazasini `data/local-v24/` ichida saqlaydi, SMS va manzil qidiruvini mahalliy sinov javoblari bilan ishlatadi. Faqat sun’iy ma’lumotlar kiriting. [Lokal administrator, geokoder va tekshiruvlar](HANDOFF.md).

## V2.3 konfiguratsiyasi va avvalgi ish tartibi

[Reliz qaydlari](RELEASE_NOTES.md) · [Render uchun tayyorgarlik](DEPLOYMENT.md) · [SQLite → Neon tahlili](NEON_MIGRATION.md)

Mijoz sahifasi [menyu](http://localhost:3000/), xodimlar uchun [boshqaruv paneli](http://localhost:3000/admin). Express serveri Neon PostgreSQL bilan ishlaydi. Mahalliy preview va standart testlar SQLite ishlatadi. Node.js 24 yoki yuqori versiyasi kerak. Sinovlar Node 26 va Chrome bilan bajarilgan.

## Mahalliy ko‘rib chiqish

Loyiha papkasidagi PowerShell terminalida birinchi o‘rnatish uchun `npm.cmd ci` va `npm.cmd run build` ishlating. Tayyor ish joyida qayta o‘rnatish kerak emas.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run admin -- --preview
npm.cmd run preview
```

Oddiy previewda SMS va Telegram o‘chiq. Soxta OTP bilan kirish uchun alohida `npm.cmd run preview:mock` rejimini va `npm.cmd run admin -- --preview --mock` buyrug‘ini ishlating. Server ishlayotgan bo‘lsa, ikkinchi nusxani ishga tushirmang. Login 3–40 ta lotin harfi, raqam, nuqta, chiziqcha yoki pastki chiziqdan iborat bo‘lsin. Parol 12–256 belgidan iborat bo‘lishi kerak. Parol menejerida yaratilgan noyob parolni kiriting. Kiritish paytida u ko‘rinmaydi. Tayyor parol yo‘q. Mavjud login almashtirilmaydi. Parol scrypt bilan tuzlangan xesh sifatida saqlanadi. Paneldagi sessiya 12 soat amal qiladi. Umumiy kompyuterda ish tugagach chiqish tugmasini bosing.

`preview` va `preview:devsms` rejimlari faqat shu kompyuterda ishlaydi. `data/preview.db` qayta ishga tushganda saqlanadi. Bu rejim Telegramni o‘chiradi. Yangi ko‘rib chiqish bazasida kun-u tun buyurtma berish mumkin, yetkazish bepul. Ko‘rib chiqish bazasiga haqiqiy mijoz ma’lumotlarini kiritmang.

## Asosiy baza va hosting

Neon Frankfurt bazasiga ko‘chirish bajarildi. [Migratsiya, zaxira va tiklash](NEON_MIGRATION.md) hamda [Render Free](DEPLOYMENT.md) yo‘riqnomasini ko‘ring. Sozlangan muhitda `npm.cmd run db:check`, `npm.cmd run db:backup`, `npm.cmd run admin` va `npm.cmd start` asosiy PostgreSQL bazasidan foydalanadi. Ishlab chiqarishda `DB_ENGINE=postgres`, noyob sessiya siri va HTTPS kerak. PostgreSQL sxemasi mavjud bo‘lmasa server xato bilan to‘xtaydi. SQLite preview zaxirasi uchun `npm.cmd run backup -- --preview` ishlating.

## Kundalik ish

- **Buyurtmalar** bo‘limida mijoz, manzil, joylashuv, izoh, o‘lchamlar, to‘lov va summa ko‘rinadi. Keyingi qadam tugmasini bosing yoki bekor qilish sababini yozing. Mijoz faqat yangi buyurtmani o‘zi bekor qila oladi. Mehmon buyurtmalari brauzerdagi himoyalangan cookie orqali ko‘rinadi. U o‘chirilsa, eski buyurtmalarga kirish yo‘qoladi.
- **Bosh sahifa** tushumni Toshkent vaqti bilan yakunlangan buyurtmalardan hisoblaydi. Faol buyurtmalarga yangi buyurtmalar ham kiradi. Savdo grafigida kunlik uch soatlik kesimlar yoki yetti kunni tanlang.
- **Menyu** bo‘limida o‘lchamsiz mahsulot narxi telefon orqali so‘raladi. Sotish uchun o‘lcham va musbat narx kiriting. Rasm hajmi 6 MB gacha, JPG, PNG yoki WebP. Taomni arxivdan tiklash yoki vaqtincha to‘xtatish mumkin. Muddat tugaganda keyingi so‘rovda u yana ko‘rinadi.
- **Aksiyalar** bo‘limida promokodlar va sakkiztagacha banner boshqariladi. Banner bo‘lmasa, tanlangan taomlar chiqadi.
- **Sozlamalar** bo‘limida ish vaqti barcha kunlar uchun belgilanadi. Vaqtlar teng bo‘lsa, restoran kun-u tun ochiq. Tanaffus yoki yopilish mavjud buyurtmalarni yakunlashga to‘sqinlik qilmaydi.

## Bildirishnomalar

Har bir qurilmada panelni ochib **Ovozni yoqish** tugmasini bosing. Qo‘ng‘iroq belgisidan ovozni sinang. Brauzer sahifani yangilagach qayta ruxsat kerak bo‘lishi mumkin. Bir brauzer profilidagi oynalar Web Locks va umumiy xotira orqali kelishadi. Har xil qurilmalar mustaqil signal beradi. Yangi buyurtmalar qolsa, eslatma taxminan 3 soniyada takrorlanadi. SSE qayta ulanadi, aloqa uzilganda qo‘shimcha tekshiruv har 12 soniyada bajariladi. Brauzer yopiq, qurilma uyquda yoki ovoz tizimda o‘chirilgan bo‘lsa, signal eshitilmasligi mumkin.

Asl MP3 mavjud bo‘lganda uni `audio/new-order.mp3` yoki `public/audio/new-order.mp3` ga qo‘ying. Fayl topilmasa yoki o‘qilmasa Web Audio orqali ikki tovush ishlaydi.

Telegram uchun asosiy server muhitida `TELEGRAM_BOT_TOKEN` va `TELEGRAM_CHAT_ID` o‘rnating. Botga yopiq chatga xabar yozish ruxsatini bering. Mijoz ma’lumotlari chatga yuborilishini hisobga oling. Tokenni brauzer kodiga yoki repozitoriyga qo‘ymang. Bildirishnoma tranzaksiyadan so‘ng yuboriladi. Xatolikda buyurtma saqlanadi, avtomatik qayta yuborish navbati yo‘q.

## Menyu va tasvirlar

[Rasmiy menyu](https://qaroqchipizzamenyu.netlify.app/) asosida `server/menu.json` yaratilgan. Imlo va ingredient atamalari o‘zbekchalashtirilgan. 12 ta pitsa, 3 ta doner, 2 ta burger, 3 ta hot dog, 5 ta lavash, 3 ta qo‘shimcha, 6 ta ichimlik. Gazli va energetik ichimliklar guruhlarida narx ko‘rsatilmagan. Pitsalar 25, 35, 40, 48 cm. Foto ko‘rinishidagi 34 ta tasvir va asosiy banner ImageGen yordamida yaratilgan. Taomlar amalda farq qilishi mumkin. Asl `public/assets/logo-1.png` saqlangan. DM Sans, Outfit, Manrope va Lucide litsenziyalari `public/assets` ichida.

## Sinovlar

```powershell
npm.cmd test
npm.cmd run e2e
npm.cmd run e2e:account
node test/recovery.js
npm.cmd run lint
npm.cmd run build
node test/verify-menu.js ../.cache/menu.html
```

Oxirgi buyruq rasmiy saytning mahalliy HTML nusxasini talab qiladi. Brauzer sinovi uchun Chrome o‘rnatilgan bo‘lishi kerak. Sinovlar alohida `qa/isolated-*` bazalaridan foydalanadi. Ekran tasvirlari `qa` papkasida. Bildirishnoma sinovi Web Audio generatorining ishga tushishini o‘lchaydi. Telegram sinovlari mahalliy soxta transportdan foydalanadi. Build mahalliy shrift, logo va SVG belgilarini tayyorlaydi hamda menyu rasmlarini tekshiradi. Loyiha oddiy JavaScript bo‘lib, alohida TypeScript bosqichi yo‘q. Ovoz cheklovi, qayta urinish va SSE uzilishini tekshirish uchun `node test/recovery.js` ishlating.

## V2.3 · Telefon orqali kirish

Mijoz [menyusi](http://localhost:3000/), [admin](http://localhost:3000/admin) va [server holati](http://localhost:3000/healthz) mahalliy manzilda ishlaydi. Bir vaqtda bitta rejimni tanlang.

| Buyruq | Vazifa |
| --- | --- |
| `npm.cmd run sms:balance` | Faqat DevSMS V1 balansini so‘raydi. Tokenni chiqarmaydi. |
| `npm.cmd run preview:devsms` | `data/preview.db` bilan ishlaydi. Faqat egasining qo‘lda bir martalik pullik SMS sinovi uchun. Qayta yuborish o‘chiq. |
| `npm.cmd run preview` | Xuddi shu baza. SMS jo‘natish o‘chiq. |
| `npm.cmd run preview:mock` | Alohida `data/mock-preview.db`. Faqat soxta kod. Admin yoki zaxira buyrug‘iga `--preview --mock` bering. |
| `npm.cmd run e2e:account` | Chrome orqali profil, xarita, promo, fikr va QR tekshiruvlari. Tashqi xizmatlar o‘rniga sinov javoblari ishlatiladi. |

Server `SMS_PROVIDER`, `DEVSMS_API_TOKEN`, `DEVSMS_SERVICE_NAME` va `SESSION_SECRET` ni muhitdan oladi. Asl `.env` faylini almashtirmang. [DevSMS hujjati](https://devsms.uz/docs/api?lang=uz) bo‘yicha V1 so‘rov shakli tekshirildi. Balansni o‘qish va SMS jo‘natish ruxsatlari alohida. `GET /api/v1/balance` muvaffaqiyatli bo‘lsa, `POST /api/v1/sms` ga 998 bilan boshlangan raqam, `otp.template_type` (ro‘yxatdan o‘tishda 3, kirishda 4), `otp.service_name` va `otp.code` yuboriladi. Har bir so‘rovda yangi UUID `Idempotency-Key` mavjud. Eskiz ixtiyoriy adapter sifatida saqlangan.

**Sinov byudjeti 214 so‘m.** Narx tasdiqlanmagani uchun qo‘lda sinash rejimi bitta urinish oldidan butun byudjetni band qiladi. Bu qiymat xizmat tarifi emas. Balans tekshiruvi ishlamasa yoki band qilinadigan summaga yetmasa, SMS so‘ralmaydi va mablag‘ band qilinmaydi. So‘rovdan keyin aloqa uzilsa ham band yozuv qoladi. Avtomatik takrorlash yo‘q. Limit har bir baza yoki sxemada alohida hisoblanadi. Bir token bilan bir nechta bazada jo‘natishni yoqmang. Tashqi hisobdagi haqiqiy narx va qoldiqni operator tekshiradi. Asosiy serverda jonli SMS alohida `SMS_LIVE_ENABLED=1` talab qiladi.

Olti xonali kod 180 soniya amal qiladi. 60 soniya ichida qayta so‘rash mumkin emas. Beshta xatodan keyin kod ishlamaydi. IP va telefon bo‘yicha chegaralar mavjud. Sessiya 30 kunlik HttpOnly cookie bilan saqlanadi. Ismni tahrirlash, manzilni rozilik bilan qo‘shish va o‘chirish, sevimlilar, buyurtmalar tarixi va chiqish mavjud. Mehmon savati kirishda saqlanadi. Mehmon buyurtmasi telefon raqami asosida profilga o‘tkazilmaydi. Yakunlangan buyurtmaga bir marta baho va fikr qoldirish mumkin. Admin mijozni qidirishi, tarixini ko‘rishi va sessiyalarini tugatishi mumkin.

## Xarita va aksiyalar

Mahalliy Yandex sinovi uchun `localhost` ishlating. Ruxsat berilmagan hostda avtomatik OpenFreeMap ishga tushadi. Yandex Maps 3.0 faqat kerak bo‘lganda yuklanadi. Brauzer uchun `YANDEX_MAPS_KEY` ni ruxsatli HTTP Referer manzillari bilan cheklang. GPS faqat tugma bosilganda ishlaydi. Xarita yuklanmasa OpenFreeMap va MapLibre, so‘ng qo‘lda matn kiritish mavjud. Joylashuv oynasida muqobil xaritani ham tanlash mumkin. Geokoder, masofaga bog‘liq tarif va xarita plitalari keshi ishlatilmaydi. Restoran koordinatalari 41.6900375, 60.739171875. Admin Yandex va Google yo‘nalishlarini ochishi mumkin.

Foiz, so‘m yoki bepul yetkazish aksiyalarida Toshkent vaqti, amal qilish oralig‘i, chegirma chegarasi, minimal summa, taom yoki toifa, umumiy va mijoz limiti sozlanadi. Mijoz limiti akkaunt yoki buyurtma telefonini hisobga oladi. Mehmon telefoni tasdiqlanmaydi. Chegirma mos taomlargagina qo‘llanadi. Buyurtma va aksiya sarfi bitta tranzaksiyada saqlanadi. Bekor qilingan buyurtma ham foydalanish tarixida qoladi. Savdo ko‘rsatkichi faqat yakunlangan buyurtmalardan hisoblanadi. Previewda `PIZZA20` mavjud.

Sozlamalardagi QR tugmasi menyu uchun SVG tayyorlaydi. Manzil `SITE_URL` ning sayt ildizidir. Localhost QR boshqa telefon uchun yaroqsiz. Chop etishdan oldin haqiqiy domen va telefon bilan tekshiring. Hisob, buyurtma, API va xarita plitalari PWA statik keshiga kirmaydi.
