# Qaroqchi Pizza · V2.3 ochiq ishlar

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
