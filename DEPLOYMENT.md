# Qaroqchi Pizza V2.7

Avval zaxira va 003.sql migratsiyasi, so‘ng Render’da tekshirilgan commitni deploy qilish kerak. Avtomatik deploy o‘chiq. [V2.7 qo‘llanmasi va sinovlar](V27.md)

---

# V2.6 · Joylashtirishga tayyorgarlik

Ushbu relizda deploy bajarilmadi. `render.yaml` avtomatik deployni o‘chiradi. Kelajakdagi alohida ruxsatli yangilashdan oldin bazani zaxiralang, [002 migratsiyasini](NEON_MIGRATION.md) sinang. Bir nechta jarayonda `QP_LISTEN_URL` ayni PostgreSQL bazasining to‘g‘ridan-to‘g‘ri, TLS bilan himoyalangan ulanishi bo‘lishi kerak. Tranzaksion pooler LISTEN uchun mos emas. Proksi SSE ni buferlamasin. Heartbeat 10 soniya, ulanishda holat qayta olinadi.

`GOOGLE_MAPS_BROWSER_KEY` faqat brauzer uchun. [Google tavsiyalari](https://developers.google.com/maps/api-security-best-practices) asosida kerakli sayt va APIlargagina ruxsat bering. Lokal sinov manzillari `http://localhost:3240/*` va `http://127.0.0.1:3240/*`. Maps JavaScript API, Places API (New) va [Geocoding](https://developers.google.com/maps/documentation/javascript/geocoding) uchun billing va aktivatsiyani tekshiring. Advanced Marker uchun `GOOGLE_MAPS_MAP_ID` sozlang. Demo Map ID faqat sinov uchun. Maxfiy server kalitini brauzer parametrlariga bermang.

---

## Tarixiy qaydlar

Quyida oldingi versiyalar saqlangan. V2.6 uchun yuqoridagi ko‘rsatmalar amal qiladi.

# Render Free · Qaroqchi Pizza 2.3

[render.yaml](render.yaml) konfiguratsiyasi tayyor. Hali deploy qilinmagan. GitHub’da [reliz tarmog‘i](https://github.com/mirzobek1204/qaroqchi_pizza_menu/tree/release/qaroqchi-pizza-v2) tanlanadi. Blueprintni qo‘llash birinchi deployni boshlashi mumkin. [Render Free](https://render.com/docs/free) xizmatida 15 daqiqa kiruvchi trafik bo‘lmasa server uyquga ketadi. Mahalliy disk vaqtinchalik. Doimiy mavjudlik talab qilinganda ushbu cheklovni hisobga oling.

| Render | Qiymat |
| --- | --- |
| Xizmat | Web Service · Node · qaroqchi-pizza |
| Region va tarif | Frankfurt · Free |
| Branch | `release/qaroqchi-pizza-v2` |
| Root | Repozitoriy ildizi |
| Build | `npm ci --omit=dev && npm run build` |
| Start | `npm start` |
| Health check | `/healthz` bazani ham tekshiradi |
| Auto deploy | Off |
| Disk | Kerak emas. Rasmlar PostgreSQL media jadvalida |

## Muhit

- `DATABASE_URL` uchun Neon Frankfurt loyihasining pooled ulanishini Render maxfiy sozlamasiga kiriting. `PG_SCHEMA=qaroqchi`, `DB_ENGINE=postgres`. [Migratsiya](NEON_MIGRATION.md) bajarilgan.
- `SITE_URL` saytning yakuniy HTTPS ildiz manzili. `SESSION_SECRET` Blueprint orqali yaratiladi. Qo‘lda sozlasangiz kamida 32 belgili yangi tasodifiy sir tanlang. Eski mahalliy namuna yaroqsiz.
- `NODE_ENV=production`, `NODE_VERSION=>=24.13.0 <25`, `BIND_HOST=0.0.0.0`. `PORT` Render tomonidan beriladi. `TRUST_PROXY_HOPS=1` uchun yagona ishonchli proksi va mijoz IP manzilini tekshiring.
- `SMS_PROVIDER=devsms`, `SMS_LIVE_ENABLED=0`, `SMS_DAILY_LIMIT=1`, `SMS_BUDGET_UZS=214`, `SMS_MAX_COST_UZS=214`. Pullik SMS va Telegram o‘chiq. DevSMS tokenini faqat egasi ruxsat bergach maxfiy sozlamaga qo‘shing. Yandex uchun yakuniy domenga cheklangan brauzer kaliti ixtiyoriy. Kalitsiz OpenFreeMap ishlaydi.

## Ishga tushirishdan oldin

Neon’da kerakli huquqlarga ega alohida xizmat rolini tekshiring. Egasi himoyalangan terminalda shu Neon bazasiga ulangan holda `npm run admin` bilan admin yaratadi. Parol yashirin kiritiladi. Boshqa kompyuterda preview bayrog‘ini ishlatmang. Bitta xizmat instansiyasida SSE va tezlik cheklovlari ishlaydi. HTTPS, cookie, QR, menyu, xarita, ovoz va qayta ulanishni yakuniy domenda tekshiring. Zaxiralarni muntazam tashqi shifrlangan saqlash joyiga olib chiqing. [Render Blueprint maydonlari](https://render.com/docs/blueprint-spec).
