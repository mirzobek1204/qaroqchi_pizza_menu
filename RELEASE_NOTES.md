# Qaroqchi Pizza 2.3.0

2026-12-28 · [Reliz tarmog‘i](https://github.com/mirzobek1204/qaroqchi_pizza_menu/tree/release/qaroqchi-pizza-v2)

## Mijozlar uchun

- Mehmon savatini saqlagan holda telefon orqali ro‘yxatdan o‘tish va kirish. Profil, sevimlilar, rozilik bilan saqlanadigan manzillar va buyurtma tarixi.
- Yandex Maps, OpenFreeMap, ixtiyoriy GPS va matn orqali manzil tanlash. Olib ketish va yetkazish uchun alohida oqimlar.
- Chegirma oynalari, taom va toifa chegaralari, aksiya kodini nusxalash va yakunlangan buyurtmani baholash.
- Mobil interfeys, mahalliy shriftlar, oflayn holat xabari va yangilangan PWA keshi.

## Restoran uchun

- Mijoz qidiruvi, tarix, sessiyalarni bekor qilish, fikrlar, yo‘nalish havolalari va menyu QR kodi.
- Foiz, belgilangan summa va bepul yetkazish aksiyalari. Foydalanish tarixi va aksiya arxivi mahsulotlardan alohida boshqariladi.
- DevSMS V1, alohida soxta SMS bazasi, 180 soniyalik kod, 60 soniyalik kutish, besh urinish va takroriy xarajatdan himoya. Tarmoq uzilganda band summa saqlanadi.

## Yangilash

1. Avval SQLite zaxirasini va yuklangan fayllarni saqlang. Yangi kodni tiklangan nusxada tekshiring. PostgreSQL migratsiyasi alohida buyruq bilan bajariladi.
2. [README](README.md) bo‘yicha bog‘liqliklarni o‘rnating va statik resurslarni yig‘ing. Mavjud muhitni saqlang. Ishlab chiqarish uchun noyob sessiya siri kerak.
3. [Render Free](DEPLOYMENT.md) va [Neon PostgreSQL](NEON_MIGRATION.md) uchun konfiguratsiya tayyor. Sessiyalar, buyurtmalar va yuklangan rasmlarning server qayta ishga tushganda saqlanishi tekshirildi.

## Tekshiruv va chegaralar

20 ta API va xizmat sinovi, ikkala Chrome to‘plami, ovoz hamda SSE tiklanishi, PWA, 34 ta menyu yozuvi, build va lint o‘tdi. Yandex va OpenFreeMap mahalliy brauzerda tekshirildi. Avtomatik sinovlarda haqiqiy SMS yuborilmaydi. Operator orqali yetkazish, yakuniy domen, mobil qurilma va hosting alohida tekshiruv talab qiladi.
