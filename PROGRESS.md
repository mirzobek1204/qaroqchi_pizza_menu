# Qaroqchi Pizza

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
