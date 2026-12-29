# 3.1.0 · Android 2.0.3 (7) · 2026-12-29

[O‘tish rejasi](HANDOFF.md) bo‘yicha Google production sozlamalari, eski Android mijozlarining yangilanishi, telefon va printer sinovi, Firebase, zaxira, 005 hamda jonli 3.1 relizi kutmoqda. APK imzolandi.

## Avvalgi qaydlar

V2 kalit arxivi, Android qurilma sinovi, Firebase, Render Google kalitlari, eski APK mijozlari o‘tishi, 005 migratsiyasi, deploy, printer va tarqatish [HANDOFF.md](HANDOFF.md) bo‘yicha qolgan.
---

# V3.0 open work

| Status | Remaining work |
| --- | --- |
| BLOCKED | Restore access to the original Android signing key and password file through the owner's private signing environment. The local build is unsigned. |
| BLOCKED | Supply an emulator or device for real WebView navigation, keyboard and insets, location permissions, foreground announcements, transfer interruptions, package installer and upgrade over 1.0.1. Verify sessions, cart and history after installation. |
| BLOCKED | Google returned REQUEST_DENIED for reverse geocoding. Check API access, billing and allowed origins with the owner. Repeat pin-to-address testing on approved web and WebView origins. |
| BLOCKED | No configured Firebase project or authorized sender was found. Background FCM requires project configuration, a trusted sender, token lifecycle and notification consent. |
| NOT TESTED | Production and carrier SMS, push delivery, GitHub release download and real campaign publication were intentionally excluded. No production or publication permission was granted. |
| NOT TESTED | Human checkout time, field INP, representative Android startup and large-dataset throughput need separate measurements. |
| PARTIAL | Guest identity is phone-based. Review whether only verified customers may use high-value campaigns. All administrators share the current financial permission level. |
| PARTIAL | Pricing uses the existing Beruniy delivery rules. Confirm any future geofence, bonus policy, historical costs, expense categories and refund accounting before launch. |

The preview, test commands, schema procedure and release gates are in [HANDOFF.md](HANDOFF.md).

---

## V2 archive

Historical notes follow. The V3 instructions above supersede the previous launch, deployment and test guidance.

# Qaroqchi Pizza V2.7

Qolgan ishlar — haqiqiy qurilmada APK, GPS, bildirishnoma va ovoz sinovi, Google Maps sozlamalari, ruxsatdan keyin production migratsiyasi, deploy va admin kirishini tekshirish. [V2.7 qo‘llanmasi va sinovlar](V27.md)

---

# V2.6 · Ochiq ishlar

- **BLOCKED** Google Cloud loyihasida billing va Geocoding API mavjudligini tasdiqlash. Kalitning ruxsat etilgan sayt va API ro‘yxatini tekshirish. Keyin pin orqali teskari geokodlashni qayta sinash.
- **PARTIAL** Jismoniy telefonda GPS, klaviatura, PWA o‘rnatilishi, fon rejimi va simli/Bluetooth karnay balandligini tekshirish. Chrome sinovida geolokatsiya koordinatalari dasturiy berildi.
- **PARTIAL** Haqiqiy ish vaqtini administrator belgilaydi. Production tezligi o‘lchanmadi. Alohida ruxsatsiz deploy va production migratsiyasi bajarilmaydi.
- Avvaldan narxi tasdiqlanmagan ikki ichimlik uchun mavjud filtr saqlandi. [Bajarilgan ishlar](RELEASE_NOTES.md).

---

## Tarixiy qaydlar

Quyida oldingi versiyalar saqlangan. V2.6 uchun yuqoridagi ko‘rsatmalar amal qiladi.

# Qaroqchi Pizza · V2.4

## V2.5 lokal tekshiruvlari

- [x] `.env` dan lokal admin login va Google Maps Demo key o‘qish.
- [x] Izolyatsiyalangan `data/local-v25/menu.db` SQLite preview.
- [x] Desktop va mobil katalog kartalari, mahsulot bottom sheet va dinamik narxlar.
- [x] Admin mahsulot yaratish/tahrirlash, rasm previewsi, ko‘rinish toggle’i va mobil navigatsiya.
- [x] Build, lint, API, storefront, admin va account E2E sinovlari.
- [x] `qa/v25/` screenshot galereyasi.
- [ ] Google Demo key bilan gerçek plitalar va Places quota’ni qo‘lda minimal tekshirish.
- [ ] Fizik Android qurilmada GPS, klaviatura, PWA va fon audio tekshiruvi.

- [x] Ajratilgan SQLite, soxta SMS va mahalliy manzil qidiruvi bilan preview.
- [x] Asl ranglar va brend, V2.3 rasmlari, variant 02 kartochkalari, qidiruvdan boshlanadigan manzil oynasi, Beruniy soati.
- [x] 13 ekran, 200% matn, OTP, akkaunt, savat, admin, SSE, ovoz, takroriy yuborish va PWA uchun lokal QA.
- [ ] Jismoniy Android telefonda klaviatura, GPS aniqligi, ruxsatlar, sensorli xarita, PWA o‘rnatish va fon rejimidagi ovozni tekshirish.
- [ ] Jonli qidiruv uchun avtoto‘ldirishga ruxsatli geokoder, Beruniy qamrovi va manba talablari bo‘yicha tekshiruv. Buni [lokal preview](HANDOFF.md) dan alohida bajaring.
- [ ] Ikki yashirin ichimlik narxini restoran tasdiqlagach, amaldagi server filtri va testlarni katalog qaroriga moslashtirish.

## V2.3 dan qolgan tarixiy ro‘yxat

Quyidagi tashqi xizmat ishlari V2.4 lokal sinoviga kirmaydi.

- [x] Neon PostgreSQL ko‘chirish, zaxira, tiklash va restart sinovlari.
- [x] Render Free uchun disk talab qilmaydigan Blueprint.
- [ ] [Render](DEPLOYMENT.md) domeni, yangi sessiya siri, xizmat roli, admin, zaxira jadvali va ishlab chiqarish oldi tekshiruvlari.

- [x] [DevSMS V1](https://devsms.uz/docs/api?lang=uz) so‘rov shakllari va autentifikatsiya tekshirildi. Jonli balans so‘rovi muvaffaqiyatli. Limit, kod muddati, takroriy so‘rov hamda timeout sinovlari soxta transportda o‘tdi.
- [ ] Jonli sinovdan oldin egasi joriy balans va mahalliy limitni tekshiradi. SMS ni faqat egasi qo‘lda so‘raydi. [Yo‘riqnoma](HANDOFF.md) bo‘yicha ro‘yxatdan o‘tish yoki kirishni, yetkazishni va haqiqiy xarajatni tekshirish. Ikkala amalni alohida jonli sinash uchun joriy limit yetmaydi.
- [x] Chrome’da `localhost` orqali haqiqiy Yandex va OpenFreeMap plitalari, marker, nuqta tanlash va atributsiya tekshirildi. `127.0.0.1` da Yandex 403 javobidan keyin OpenFreeMap ishladi.
- [ ] Telefonda xaritalarni sinash. Ishga chiqarishdan oldin haqiqiy domen uchun Yandex HTTP Referer cheklovi va tarif shartlarini tekshirish.
- [ ] Haqiqiy domen tasdiqlangach `SITE_URL` bilan QR ni qayta yaratish va telefon orqali skanerlash. PWA o‘rnatish, ovoz va GPS ruxsatlarini jismoniy qurilmada tekshirish.
- [ ] Preview adminini egasi shaxsiy parol yordamida yaratadi. Asosiy serverga tegishdan oldin HTTPS, aniq proksi sozlamasi, maxfiy kalitlar, saqlash muddati va zaxiralarni tekshirish.
- [ ] Keyingi bosqichda Telegram hisobini sozlash, haqiqiy suratlar, combo, CSV/XLSX, onlayn to‘lov va katta buyurtma tarixini sahifalashni ko‘rib chiqish.

Manzillar, profil, mijoz tarixi, sevimlilar, kampaniyalar, QR generatori va buyurtma fikrlari mahalliy sinovdan o‘tdi.
