# Qaroqchi Pizza

Mijoz sahifasi [menyu](http://127.0.0.1:3000/), xodimlar uchun [boshqaruv paneli](http://127.0.0.1:3000/admin). Ikkalasi Express va bitta SQLite bazasidan foydalanadi. Node.js 24 yoki yuqori versiyasi kerak. Sinovlar Node 26 va Chrome bilan bajarilgan.

## Mahalliy koвЂrib chiqish

Loyiha papkasidagi PowerShell terminalida birinchi oвЂrnatish uchun `npm.cmd ci` va `npm.cmd run build` ishlating. Tayyor ish joyida qayta oвЂrnatish kerak emas.

```powershell
npm.cmd run admin -- --preview
npm.cmd run preview
```

Server ishlab turgan boвЂlsa, yangi terminalda faqat birinchi buyruqni bajaring. Login 3вЂ“40 ta lotin harfi, raqam, nuqta, chiziqcha yoki pastki chiziqdan iborat boвЂlsin. Parol 12вЂ“256 belgidan iborat boвЂlishi kerak. Parol menejerida yaratilgan noyob parolni kiriting. Kiritish paytida u koвЂrinmaydi. Tayyor parol yoвЂq. Mavjud login almashtirilmaydi. Parol scrypt bilan tuzlangan xesh sifatida saqlanadi. Paneldagi sessiya 12 soat amal qiladi. Umumiy kompyuterda ish tugagach chiqish tugmasini bosing.

`preview` rejimi faqat shu kompyuterda ishlaydi. `data/preview.db` qayta ishga tushganda saqlanadi. Bu rejim Telegramni oвЂchiradi. Yangi koвЂrib chiqish bazasida kun-u tun buyurtma berish mumkin, yetkazish bepul. KoвЂrib chiqish bazasiga haqiqiy mijoz maвЂ™lumotlarini kiritmang.

## Asosiy baza

`npm.cmd run backup` sozlangan SQLite bazasining vaqt belgili nusxasini yaratadi. KoвЂrib chiqish bazasi uchun `npm.cmd run backup -- --preview` ishlating. Nusxalarni yopiq, shifrlangan saqlash joyiga koвЂchiring. `server/uploads` rasmlarini ham alohida saqlang. Tiklash uchun serverni toвЂxtatib, nusxani yangi nomli bazaga koвЂchiring. `DB_PATH` bilan ushbu nusxani tanlang va `PRAGMA integrity_check` natijasini tekshiring.

Asosiy bazada dastlab zaxira oling. `npm.cmd run admin` asosiy bazaga admin qoвЂshadi. `npm.cmd start` loyiha `.env` faylidagi `PORT` va `DB_PATH` qiymatlarini ishlatadi. Standart manzil `127.0.0.1:3000` va baza `data/qaroqchi.db`. Bir xil portda preview va asosiy serverni bir vaqtda ishga tushirmang. Mavjud `.env` faylini almashtirmang. `ADMIN_USERNAME` va `ADMIN_PASSWORD` avtomatik admin yaratmaydi.

`server/migrate.js` bir martalik tranzaksiyada ustunlar va rasmiy menyuni qoвЂshadi. Dastlabki namunalar nom, rasm va tavsif boвЂyicha aniqlanib, ommaviy menyudan yashiriladi. Eski yozuvlar saqlanadi. `npm.cmd run seed` ham shu migratsiyani bajaradi. Ishga tushirishdan oldin ish soati, yetkazish haqi, mavjud promokodlar va taomlarni tasdiqlang. Eski bazada yetkazish narxi 15 000 soвЂm, rasmiy sahifada bepul. Sozlamalarda narxni oвЂzgartirish mumkin.

Internetga chiqarishdan oldin HTTPS, `NODE_ENV=production`, doimiy disk, yopiq zaxiralar va maxfiy maвЂ™lumotlarni saqlash muddatini sozlang. Server bitta Node jarayoniga moвЂljallangan. Teskari proksi mijoz yuborgan Host qiymatini saqlashi va SSE javoblarini buferlamasligi kerak. IP boвЂyicha cheklovlar uchun proksi ishonch chegaralarini alohida sozlang. Bu loyiha internetga joylanmadi.

## Kundalik ish

- **Buyurtmalar** boвЂlimida mijoz, manzil, joylashuv, izoh, oвЂlchamlar, toвЂlov va summa koвЂrinadi. Keyingi qadam tugmasini bosing yoki bekor qilish sababini yozing. Mijoz faqat yangi buyurtmani oвЂzi bekor qila oladi. Mehmon buyurtmalari brauzerdagi himoyalangan cookie orqali koвЂrinadi. U oвЂchirilsa, eski buyurtmalarga kirish yoвЂqoladi.
- **Bosh sahifa** tushumni Toshkent vaqti bilan yakunlangan buyurtmalardan hisoblaydi. Faol buyurtmalarga yangi buyurtmalar ham kiradi. Savdo grafigida kunlik uch soatlik kesimlar yoki yetti kunni tanlang.
- **Menyu** boвЂlimida oвЂlchamsiz mahsulot narxi telefon orqali soвЂraladi. Sotish uchun oвЂlcham va musbat narx kiriting. Rasm hajmi 6 MB gacha, JPG, PNG yoki WebP. Taomni arxivdan tiklash yoki vaqtincha toвЂxtatish mumkin. Muddat tugaganda keyingi soвЂrovda u yana koвЂrinadi.
- **Aksiyalar** boвЂlimida promokodlar va sakkiztagacha banner boshqariladi. Banner boвЂlmasa, tanlangan taomlar chiqadi.
- **Sozlamalar** boвЂlimida ish vaqti barcha kunlar uchun belgilanadi. Vaqtlar teng boвЂlsa, restoran kun-u tun ochiq. Tanaffus yoki yopilish mavjud buyurtmalarni yakunlashga toвЂsqinlik qilmaydi.

## Bildirishnomalar

Har bir qurilmada panelni ochib **Ovozni yoqish** tugmasini bosing. QoвЂngвЂiroq belgisidan ovozni sinang. Brauzer sahifani yangilagach qayta ruxsat kerak boвЂlishi mumkin. Bir brauzer profilidagi oynalar Web Locks va umumiy xotira orqali kelishadi. Har xil qurilmalar mustaqil signal beradi. Yangi buyurtmalar qolsa, eslatma taxminan 15 soniyada takrorlanadi. SSE qayta ulanadi, qoвЂshimcha tekshiruv har 12 soniyada bajariladi. Brauzer yopiq, qurilma uyquda yoki ovoz tizimda oвЂchirilgan boвЂlsa, signal eshitilmasligi mumkin.

Asl MP3 mavjud boвЂlganda uni `audio/new-order.mp3` yoki `public/audio/new-order.mp3` ga qoвЂying. Fayl topilmasa yoki oвЂqilmasa Web Audio orqali ikki tovush ishlaydi.

Telegram uchun asosiy server muhitida `TELEGRAM_BOT_TOKEN` va `TELEGRAM_CHAT_ID` oвЂrnating. Botga yopiq chatga xabar yozish ruxsatini bering. Mijoz maвЂ™lumotlari chatga yuborilishini hisobga oling. Tokenni brauzer kodiga yoki repozitoriyga qoвЂymang. Bildirishnoma tranzaksiyadan soвЂng yuboriladi. Xatolikda buyurtma saqlanadi, avtomatik qayta yuborish navbati yoвЂq.

## Menyu va tasvirlar

[Rasmiy menyu](https://qaroqchipizzamenyu.netlify.app/) asosida `server/menu.json` yaratilgan. Imlo va ingredient atamalari oвЂzbekchalashtirilgan. 12 ta pitsa, 3 ta doner, 2 ta burger, 3 ta hot dog, 5 ta lavash, 3 ta qoвЂshimcha, 6 ta ichimlik. Gazli va energetik ichimliklar guruhlarida narx koвЂrsatilmagan. Pitsalar 25, 35, 40, 48 cm. Foto koвЂrinishidagi 34 ta tasvir va asosiy banner ImageGen yordamida yaratilgan. Taomlar amalda farq qilishi mumkin. Asl `public/assets/logo-1.png` saqlangan. Manrope va Lucide litsenziyalari `public/assets` ichida.

## Sinovlar

```powershell
npm.cmd test
npm.cmd run e2e
npm.cmd run lint
npm.cmd run build
node test/verify-menu.js ../.cache/menu.html
```

Oxirgi buyruq rasmiy saytning mahalliy HTML nusxasini talab qiladi. Brauzer sinovi uchun Chrome oвЂrnatilgan boвЂlishi kerak. Sinovlar alohida `qa/isolated-*` bazalaridan foydalanadi. Ekran tasvirlari `qa` papkasida. Bildirishnoma sinovi Web Audio generatorining ishga tushishini oвЂlchaydi. Telegram sinovlari mahalliy soxta transportdan foydalanadi. Build mahalliy shrift, logo va SVG belgilarini tayyorlaydi hamda menyu rasmlarini tekshiradi. Loyiha oddiy JavaScript boвЂlib, alohida TypeScript bosqichi yoвЂq.Ovoz cheklovi, qayta urinish va SSE uzilishini tekshirish uchun`r`node test/recovery.js ishlating.

## V2.0 mahalliy reliz

V2.0 mijoz sahifasi premium cinematic hero carousel, responsive kategoriya kartalari,
Kapitan tanlovi, tavsiya qilingan mahsulotlar, promo xizmat boвЂlimi va yorugвЂ toвЂrt
ustunli footer bilan yangilandi. Narxi tasdiqlanmagan Coca-Cola / Fanta / Sprite va
Energetik Ichimliklar yozuvlari bazada saqlanadi, ammo mijoz API va qidiruvida
koвЂrsatilmaydi yoki buyurtma qilinmaydi.

PWA manifest, versionlangan statik service worker kesh va offline xabari qoвЂshildi.
Buyurtma, SSE, admin ovozli eslatma, SQLite tranzaksiyalari va mavjud auth oqimi saqlangan.

Mahalliy preview URLвЂ™lari `http://127.0.0.1:3000/`, admin `http://127.0.0.1:3000/admin`,
health `http://127.0.0.1:3000/healthz`.

```powershell
Set-Location 'C:\Users\ACER\Downloads\qaroqchi-pizza-stage1\qaroqchi-pizza'
npm.cmd ci
npm.cmd run build
npm.cmd run preview
```

Sinovlar `npm.cmd test`, `npm.cmd run e2e`, `npm.cmd run lint` va `node test/recovery.js`.
`data/`, `.env`, `server/uploads/` va `qa/` Git orqali tarqatilmaydi.