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
