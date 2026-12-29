# 3.1.0 · Android 2.0.3 (7) · 2026-12-29

## Qurilmada tekshirish uchun imzolangan APK

| Maydon | Qiymat |
|---|---|
| Fayl | Qaroqchi-Pizza-v2.0.3.apk |
| Paket | com.qaroqchipizza.app |
| Versiya | 2.0.3 (7), minSdk 24, targetSdk 35 |
| Hajm | 2 313 597 bayt |
| APK SHA-256 | `0ea43aa46a9cb89955099e7c746e202489476cdc837a94f895a7bdb5f2728994` |
| Sertifikat SHA-256 | `20d5df839a61aae6ddd768c0e024bb154f5cd0922f19ad5dd64dee878587959b` |

1. Egasi sinov telefonida faol versiyani o‘chirmasdan APK faylini ochadi yoki `adb install -r Qaroqchi-Pizza-v2.0.3.apk` buyrug‘ini bajaradi. Saqlangan savat, tarix, status paneli, klaviatura, orqaga tugmasi va GPS tekshiriladi.
2. Bir xil raqamda boshqa build mavjud bo‘lsa, ikkitasini tarqatmang. Yangi versiya uchun yangi kod tanlang va qayta tekshiring.
3. Hozir GitHub Release yaratilmagan. Tasdiqlanganidan keyin v2.0.3 reliziga aynan tekshirilgan fayl joylanadi. Ommaviy yuklab olingan nusxa hajmi va SHA-256 yuqoridagi qiymatlarga mos bo‘lishi kerak.
4. Egasi admin panelidagi APK relizi bo‘limida versiya, kod, hajm, SHA-256 va GitHub Releases havolasini tekshiradi. Mijozlarga yuborishni faqat egasi faollashtiradi. Joriy 2.0.1 (5) sozlamasi o‘zgartirilmadi.

## Avvalgi qaydlar

PARTIAL. [Reliz shartlari](HANDOFF.md). Imzolangan yangi APK va ommaviy havola hali yo‘q. Chek oddiy buyurtma hujjati. Fiskal sertifikati yo‘q. PDF yoki printer uchun tizim dialogini ishlating. Dialogsiz chiqarish uchun alohida ruxsatli mahalliy printer agenti talab etiladi.
---

# Qaroqchi Pizza · V3.0 platform · Android 1.0.2

## Customer release text

- Buyurtmalarim belgisi faol buyurtmalar sonini real vaqtda ko‘rsatadi; u sahifa yangilanganda ham saqlanadi va buyurtma yakunlanganda yoki bekor qilinganda tozalanadi.

Savat, manzil tanlash va buyurtmani tasdiqlash alohida sahifalarda ochiladi. Aksiyalarni ko‘rish, eng foydali promokodni tanlash va qancha tejaganingizni tekshirish mumkin. Buyurtmangizni to‘rt bosqichda kuzating yoki tarixdan qayta tanlang. Yangilanishni yuklab olish jarayonini ko‘rish, bekor qilish va qayta boshlash mumkin.

## Inspection build only

| Field | Value |
| --- | --- |
| Package | `com.qaroqchipizza.app` |
| Version history checked | 1.0.0 (1), 1.0.1 (2) |
| Candidate | 1.0.2 (3) |
| Artifact | `Qaroqchi-Pizza-v1.0.2-UNSIGNED.apk` in the project root |
| Bytes | 2,289,282 |
| SHA-256 of unsigned file | `177d329b8f7ec66ac7f01492b0467a6717f06339458595be1076c340282b1e86` |
| Previous certificate SHA-256 | `e7e01e61b9e36d632e7bb1d6448f4a249e5a4b98c987051ac927654271b3df4f` |
| Signed release | BLOCKED by unavailable original keystore and password file |

The unsigned APK cannot be installed or published. The local build used JDK 17, Android platform 36 and build tools 35.0.0. Compilation emitted a deprecated API warning. The manifest, zip alignment, 89 assets, checksum and offline transfer tests passed. Native compatibility requires a signed device test.

## Future signing and publication

1. Restore the existing signing identity in a private environment. Set `JAVA_HOME`, `ANDROID_JAR`, `BUILD_TOOLS`, `KEYSTORE` and `PASS_FILE`. Keep both signing files outside source control. Do not generate a replacement key.
2. Run `npm run build` then `node android/build-windows.js`. The Windows build checks the package, version and original signer and requires v2 signing. `--unsigned` is only for inspection. Recheck with `apksigner verify --verbose --print-certs` and `zipalign -c 4`. Compute fresh bytes and SHA-256 on the **signed** APK.
3. Test upgrade over the existing application without uninstalling. Verify cancellation, retries, corrupt file rejection, Android install permission and system confirmation, retention of login, preferences, cart and order history. The bundled shell retains the existing remote API origin. Use an isolated approved test origin for device QA.
4. After authorization only, the planned GitHub Releases asset is `https://github.com/mirzobek1204/qaroqchi_pizza_menu/releases/download/v1.0.2/Qaroqchi-Pizza-v1.0.2.apk`. Verify downloaded bytes against the signed artifact. Create an inactive admin draft with version, numeric code, notes, URL, signed size and signed digest. Leave mandatory off. The owner controls activation and deactivation and can inspect audit history.
5. Check active-only metadata, optional deferral until next launch, numeric comparison and failure recovery. Android requires installation confirmation. No silent installation or automatic uninstall is performed. No upload, publication or activation has taken place.

---

## V2 archive

Historical notes follow. The V3 instructions above supersede the previous launch, deployment and test guidance.

# Qaroqchi Pizza V2.7

Mobil buyurtma soddalashtirildi. Karta yoki qo‘lda manzil, veb-adminda arxiv va qayta tiklash, Android ilovasi va reliz boshqaruvi qo‘shildi. [V2.7 qo‘llanmasi va sinovlar](V27.md)

---

# Qaroqchi Pizza V2.6

V2.5 ishchi nusxasidan davom etildi. GitHub tarmog‘i `release/qaroqchi-pizza-v2`. Production, Render va jonli baza o‘zgartirilmadi.

## Talablar va tekshiruvlar

| Holat | Talab | Natija |
| --- | --- | --- |
| COMPLETED | Avvalgi kod va ma’lumotlar | Lokal o‘zgarishlar saqlandi. Sinovlar alohida SQLite va lokal PostgreSQL 18 da ishladi. |
| COMPLETED | Statik banner | “Eng mazali pizzalar siz uchun!” asl `banner.webp`, matn, rang, CTA va xizmatlar saqlandi. Boshqa slaydlar, taymer, boshqaruv va swipe olib tashlandi. |
| COMPLETED | Kartalar va toifalar | 25/35/40/48 cm, variant narxi va savat bog‘langan. Ikki ustun, boshqa taomlar, sevimlilar, hover, tanlangan holat, gorizontal navigatsiya sinovdan o‘tdi. 34 mahsulot manbaga solishtirildi. |
| COMPLETED | Savat va mobil oynalar | Savat, tarix, tafsilot, sharh uchun tutqich, balandlik, drag, yopish, fokus, klaviatura va xavfsiz maydon. Miqdor, o‘chirish, tozalash, promo, manzil, olib ketish, bepul yetkazish, jami va takroriy so‘rov himoyasi saqlandi. |
| COMPLETED | Kuzatuv va baho | `new/accepted` birinchi bosqich, `preparing` ikkinchi, yetkazishda `ready` ikkinchi va `delivering` uchinchi. Olib ketishda `ready` uchinchi. `done` to‘rtinchi. Bekor qilish alohida. 1–5 sariq yulduz, izoh va server tekshiruvi. |
| COMPLETED | Aksiyalar va footer | Ikkilamchi bannerlar, jonli soat, ish vaqti, ochiq/yopiq belgi, telefon, xarita va yo‘nalish. Avvalgi sozlamalardagi Tuman markaziy shifoxonasi yonida, 41.6900375, 60.739171875 qayta ishlatildi. |
| COMPLETED | Ish tartibi | `Asia/Tashkent`, UTC vaqt saqlash, tungi smena, qo‘lda va avtomatik qabul, to‘xtatish, qayta yoqish, keyingi ochilish. Server yangi buyurtmani cheklaydi. Eski buyurtmalar boshqariladi. Ish soatlari o‘ylab topilmadi. |
| COMPLETED | Google Maps va Places | Chrome, localhost va 127.0.0.1 da haqiqiy xarita, HTTP 200 plitalar, pin, bosish, GPS ruxsati bilan test koordinatasi, Places natijasi, manzil, xonadon va koordinatalarni saqlash, admin pin va Google yo‘nalishi. Qo‘lda kiritish mustaqil ishlaydi. |
| BLOCKED | Google teskari geokodlash | `Geocoding Service: You must enable Billing on the Google Cloud Project`. Billingni ulash va Geocoding API ni tekshirish kerak. Cloud Console cheklovlari mustaqil tasdiqlanmadi. [Sozlash](DEPLOYMENT.md). |
| COMPLETED | SSE | Sessiya va egaga bog‘langan oqim, commitdan keyingi xabar, buffering o‘chiq, heartbeat, qayta ulanish, holatni tiklash, takroriy ID himoyasi, ulanish belgisi va alohida jarayonlar uchun PostgreSQL LISTEN/NOTIFY. Ikkita worker sinovdan o‘tdi. |
| COMPLETED | Admin navigatsiya | Yig‘iluvchi yon panel, mobil menyu, to‘qqiz bo‘lim, saqlanadigan filtrlar va ochiq dialogdagi jonli holat. |
| COMPLETED | Dashboard | Bugun, kecha, oxirgi 7 kun, oy va yil boshidan savdo, oldingi mos davrga nisbatan foiz, buyurtma holatlari, o‘rtacha chek, mijoz, qaytgan mijoz, reyting va usullar. Oldingi qiymat nol bo‘lsa foiz ko‘rsatilmaydi. |
| COMPLETED | Tahlil | Savdo, hajm, taom, pitsa o‘lchami, toifa, soat, yetkazish, yangi/qaytgan xaridorlar, baholar va promokodlar. Yetti davr, jumladan tanlangan sanalar. |
| COMPLETED | Buyurtmalar | Raqam, telefon, ism, holat, usul va sana filtrlari. Tarix, mahsulot surati, o‘lcham, miqdor, narx, chegirma, mijoz, manzil, holat vaqtlari, sabab, chop etish. Yangi buyurtma va xabarlar tarixi bitta ro‘yxatda. |
| COMPLETED | Signal | Uchta mahalliy WAV, 100% boshlang‘ich daraja, 0–100%, yoqish, o‘chirish, sinash, avtomatik ijro blokidan qaytish, Web Locks, sanagich, belgilangan kartalar va `Buyurtmani qabul qilish`. 3001 ms takrorlanish kuzatildi. Qabuldan keyin to‘xtadi. |
| COMPLETED | Mahsulot va toifalar | Qidiruv, filtr, yaratish, tahrirlash, rasm, tarkib, narx, o‘lcham, tavsiya, tartib, vaqtincha cheklash va tiklash. Narx hamda mavjudlik serverda tekshiriladi. |
| COMPLETED | Mijozlar | Ro‘yxat sanasi, aloqa, tarix, jami va yakunlangan soni, sarf, chek, oxirgi sana, segment, qidiruv va sahifalash. Profilga tegishli ikki yakunlangan savdo qaytgan mijoz sanaladi. |
| COMPLETED | Promokod va sharh | Foiz, belgilangan summa, muddat, minimal summa, limit, faollik, foydalanish tarixi va chegirma. Baho, vaqt, izoh, taqsimot, buyurtma va real vaqt yangilanishi. |
| COMPLETED | Excel | Himoyalangan `admin/report.xlsx` orqali xulosa, kun, hafta, oy, yil, buyurtma, mahsulot, o‘lcham, chegirma, promokod va mijozlar. 11 varaq, UZS format va hisoblar tekshirildi. |
| COMPLETED | Markaziy sozlamalar | Nom, koordinata, manzil, telefon, jadval, yetkazish, tayyorlash va yetkazish daqiqalari, minimal summa va xarita havolasi. Ovoz brauzer profiliga xos. |
| COMPLETED | Baza va xavfsizlik | [002 migratsiyasi](NEON_MIGRATION.md), qayta ishga tushirish, indekslar, audit, parametrli SQL, admin ruxsatlari va eski narx nusxalari tekshirildi. |
| COMPLETED | Tezlik va PWA | Ustuvor hero, kech yuklanadigan rasmlar, yangilangan kesh, maqsadli SSE yangilanishi, hisobot keshi, talabda XLSX, sahifalash. |
| COMPLETED | QA va hujjatlar | Build, Prettier lint, SQLite 25/25, PostgreSQL 25/25, admin, storefront, account, OTP, resilience, recovery, v26, relay va latency. Chrome 14 viewport, jumladan 320/360/375/390/414/768 va desktop, 200% matn. Lokal tasvirlar `qa/v26/` da. |
| PARTIAL | Jismoniy qurilmalar | Chrome emulyatsiyasi va Web Audio signallari tekshirildi. Bluetooth, simli karnay, fon rejimi, haqiqiy GPS, mobil klaviatura va PWA o‘rnatilishi qurilmada tasdiqlanmadi. |

## Hisoblash va vaqt

Savdo yakunlangan vaqtdagi `done` buyurtmalar jami. To‘lov tasdig‘i va xarajatlar alohida ma’lumot talab qiladi. Buyurtma soni yaratilgan vaqt, sharh sanasi baho yuborilgan vaqt bo‘yicha. Taom va toifalar chegirmadan oldin hisoblanadi. Yangi xaridorning birinchi yakunlangan buyurtmasi tanlangan davrda. Mehmonlar profil statistikasiga qo‘shilmaydi. Migratsiyadan oldingi yetishmagan holat va toifa ma’lumotlari taxmin qilinmaydi.

`npm.cmd run e2e:latency`. So‘nggi lokal PostgreSQL sinovi, ikkita mustaqil admin sessiyasi, 20 HTTP so‘rov, shu jumladan 2 parallel so‘rov. Millisekundlarda.

| Bosqich | Min | Median | p95 | Max |
| --- | ---: | ---: | ---: | ---: |
| HTTP yuborish → commit tasdig‘i | 6.474 | 11.555 | 32.118 | 35.486 |
| Commit → SSE jo‘natish boshlanishi | 0.032 | 0.045 | 0.100 | 0.150 |
| SSE → Chrome hodisasi | 0.560 | 0.710 | 1.621 | 2.256 |
| Hodisa → ko‘rinadigan karta kadri | 10.800 | 24.200 | 32.200 | 44.800 |
| Jami | 17.911 | 33.953 | 59.203 | 82.692 |

Node HTTP yuborishidan Chrome `requestAnimationFrame` ichidagi ko‘rinish tekshiruvigacha o‘lchandi. Soatlarni moslash uchun eng qisqa mahalliy so‘rovning yarim vaqti 0.305 ms. Ikkinchi sessiya ulanishi uzilganda o‘tkazilgan ikki buyurtma avtomatik tiklandi. Birinchi sessiyada 20 ta noyob karta. Mahalliy 200 ms maqsad bajarildi. Production tarmog‘i, sovuq start va ekran fizik kechikishi o‘lchanmadi.

---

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
