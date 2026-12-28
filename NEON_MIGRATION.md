# Qaroqchi Pizza V2.7

V2.6 dan yangilash uchun [003.sql](server/migrations/003.sql) talab etiladi. V2.7 skriptlari bilan sxemani tekshiring va zaxira oling. [V2.7 qo‘llanmasi va sinovlar](V27.md)

---

# V2.6 · PostgreSQL va SQLite

[002.sql](server/migrations/002.sql) `activity` jadvali va buyurtma, sharh, mijoz va audit indekslarini qo‘shadi. `001.sql` o‘zgarmagan. Ish vaqti va manzil `settings.platform_config` da. Yangi buyurtmalar rasm va toifa nusxasini ham saqlaydi. Eski yozuvlarning yo‘q tarixi tiklab yozilmaydi.

Kelajakda yangilashdan oldin bazaning provayder nusxasini yoki eski versiya orqali zaxirasini oling. `npm.cmd run db:migrate` tanlangan bazadagi versiya va nazorat summalarini tekshiradi. V1 uchun `upgraded`, qayta ishga tushirilganda `unchanged` kutiladi. PostgreSQL serveri ikkala versiyani tekshiradi. SQLite ishga tushganda qo‘shimcha sxemani avtomatik yaratadi.

Sinov uchun faqat maxsus lokal PostgreSQL bazasini ishlating. PowerShell sessiyasida `DATABASE_URL` ni vaqtinchalik `127.0.0.1` ulanishiga va `QP_TEST_PG` ni `1` ga sozlang. `npm.cmd test`, `npm.cmd run test:relay`, `npm.cmd run e2e:latency` vaqtinchalik `qaroqchi_qa_*` sxemalaridan foydalanadi. Test rejimida masofaviy baza rad etiladi. Reliz tekshiruvida Neon ishlatilmadi.

---

## Tarixiy qaydlar

Quyida oldingi versiyalar saqlangan. V2.6 uchun yuqoridagi ko‘rsatmalar amal qiladi.

# SQLite → Neon PostgreSQL

V2.3 `DATABASE_URL` mavjud bo‘lsa PostgreSQL ishlatadi. `DB_ENGINE=postgres` ulanish manzilisiz ishga tushishni to‘xtatadi. TLS sertifikati tekshiriladi. [Neon pooled ulanishi](https://neon.com/docs/connect/connection-pooling) uchun har bir tranzaksiya bitta ulanishda ishlaydi. Dastur sxema nomi bilan so‘rov beradi. Yozuv tranzaksiyalari uchun sxemaga tegishli advisory lock buyurtma raqamlari, promo va SMS limitlari bo‘yicha parallel so‘rovlarni tartiblaydi.

## Bajarilgan ish

Asosiy SQLite nusxasi `qaroqchi`, preview nusxasi `qaroqchi_preview` sxemasiga ko‘chirildi. IDlar kesishgani uchun ular ajratilgan. Ishlab chiqarish sxemasi `qaroqchi`. Previewda keyin kiritilgan o‘zgarishlar avtomatik uzatilmaydi. Lokal preview buyruqlari SQLite bilan qoladi.

[001.sql](server/migrations/001.sql) 17 ta ilova jadvali, yuklangan WebP uchun `media`, 11 nomlangan indeks va 13 tashqi kalitni belgilaydi. Avvalgi identifikatorlar, chek nusxalari, sessiya va OTP xeshlari, SMS bandlari, vaqt belgilari, cheklovlar va bog‘lanishlar saqlanadi. Identity hisoblagichlari manbadagi ketma-ketlik va eng katta ID bo‘yicha tiklanadi. `schema_migrations` alohida versiya va nazorat summasini saqlaydi. Qo‘llangan SQL faylini tahrirlamang.

## Xavfsiz amallar

- `npm run db:check` TLS orqali PostgreSQL ulanishini tekshiradi.
- `npm run db:import` faqat dastlabki ko‘chirish uchun. Avval yozishni to‘xtating. SQLite online backup olinadi. Eski migratsiyalar faqat qo‘shimcha nusxada ishlaydi. Yangi sxemada barcha satrlar solishtirilgach tranzaksiya tasdiqlanadi. `-- --preview` alohida preview sxemasini tanlaydi. Takroriy import mavjud yozuvlarni almashtirmaydi.
- `npm run db:migrate` bo‘sh loyihada rasmiy menyu bilan sxema yaratadi. Mavjud loyihada versiyani tekshiradi. SQLite importidan oldin bo‘sh sxemani yaratmang.
- `npm run db:backup` yoki `npm run db:backup -- --preview` ilova jadvallari, rasmlar va ketma-ketliklar uchun xususiy nusxa yaratadi. `data/backups` Gitdan chiqarilgan. Fayllar maxfiy, ularni shifrlangan joyda saqlang. Nusxa butun PostgreSQL klasteri va rollarni qamramaydi.
- Tiklash uchun vaqtinchalik terminalda `PG_SCHEMA` ni yangi `qaroqchi_restore_YYYYMMDD` nomiga o‘rnating. `npm run db:restore -- <nusxa-fayli>` faqat yangi sxemaga yozadi. Asl sxemani saqlang. Tekshiruvdan so‘ng terminalni yoping. Trafikni o‘tkazishdan oldin yangi buyurtmalar va SMS sarflarini solishtiring.
- Vaqtinchalik test sxemalari uchun PowerShell’da `$env:QP_TEST_PG='1'` belgilang. `npm.cmd test`, `npm.cmd run e2e`, `npm.cmd run e2e:account`, `node test/recovery.js` va `node test/postgres-restart.js` ni bajaring. Har bir to‘plam faqat o‘zi yaratgan tasodifiy sxemani tozalaydi. Pullik SMS ishlatilmaydi.
