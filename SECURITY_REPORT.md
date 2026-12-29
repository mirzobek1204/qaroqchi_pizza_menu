# 3.1.0 · Android 2.0.3 (7) · 2026-12-29

Ikkala DPAPI nusxasi faqat lokal, himoyalangan PostgreSQL’da tiklandi. Tekshiruv tranzaksiyasi bekor qilinib, vaqtinchalik klaster o‘chirildi. Neon’da faqat o‘qish amallari bajarildi. Bir xil telefonli ikki profilning buyurtma tarixi ajratilishi va ikki oynada sessiya yopilishi tekshirildi. [Joriy cheklovlar](HANDOFF.md).

Har bir yangi ro‘yxat alohida mijoz identifikatorini oladi. Tasdiqlanmagan raqam contact_phone ustunida. Telefon orqali tarix ochilmaydi. 30 kunlik HttpOnly sessiya, ishlab chiqarishda Secure. Profilni tiklash kaliti faqat xesh shaklida saqlanadi va bir marta ishlaydi. Tiklash avvalgi sessiyalarni tugatadi. Tasdiqlanmagan raqam bilan aksiya suiiste’moli xavfi saqlanadi.

Server narxni qayta hisoblaydi va imzolangan narx, manzil, sessiya, promo, savat va tarifni tekshiradi. QP_SUPER_ADMIN_ID aniq ko‘rsatilmasa yakuniy olib tashlash bloklanadi. Parolni qayta kiritish, tanlov va tasdiq zarur. Faqat yakunlangan yoki bekor qilingan buyurtmalar, 100 tagacha. Mustaqil nusxa, asl moliyaviy satrlar, mijoz tarixi va audit qoladi. Jismoniy o‘chirish bajarilmaydi. [Reliz cheklovlari](HANDOFF.md).
---

# Security review · V3.0 local candidate

## Scope and fixes

Reviewed the local application, admin UI, database transaction boundaries, HTTP handling, tests, dependency lock and Android update path. Regression testing used the local test fixtures and disposable PostgreSQL schemas. This is a source review and functional verification of controls. Production operations and a comprehensive independent security assessment are outside these results.

| Area | Controls and evidence |
| --- | --- |
| Authentication | Existing DevSMS flow retained with normalized Uzbek phone format, keyed OTP storage, 180-second expiry, 60-second cooldown and five attempts. Conditional atomic updates guard attempts and single consumption. Session tests cover expiry, logout, persistence, password rotation and customer isolation. |
| Permissions | Admin guard precedes finance, adjustments, expenses, catalog and update routes. Guest and account reads are scoped to the order owner. The anonymous finance probe returned 401 and authenticated local access returned 200. |
| HTTP and UI | Strict same-site cookies, production Secure flags, origin checks for supplied origins, mutation content types, bounded JSON, rate limits, output escaping and validated image uploads. Keep HTTPS and the correct trusted proxy configuration. Review externally supplied image origins before publishing. |
| Orders | Server prices current variants, availability, bundles, quantities, restaurant status, COD, delivery and totals. Repeated owner and request key pairs must have the same request digest. Transitions restrict actor and previous status. |
| Campaigns | Discovery excludes private and inactive offers. Exact-code validation is throttled. Quotes and final submission check eligibility. Redemption history is retained on cancellation, with released quota. Concurrent global and normalized-phone races passed on both engines. |
| Financial data | Integer UZS calculations, order-time cost snapshots, transactional balance checks, unique order and ledger-kind pairs, and audited adjustments. No wallet credit on cancellation. Admin-only CSV has fixed numeric and date columns. |
| Database | Bound parameters and validated identifiers, checksummed migrations, writer serialization in PostgreSQL and transactions in SQLite. Local startup, schema upgrade, backup, restore and restart tests passed. Unexpected release history fails closed. |
| Android | URL, size and digest validation, numeric version check, package and signer validation, scoped APK sharing and Android confirmation. Offline JVM tests cover transfer and numeric version logic. Device installation remains unverified. |
| Dependencies | The initial npm audit reported two high findings. Updated compression to 1.8.2 and sharp to 0.35.6 with lockfile changes. The subsequent online audit reported zero known findings at test time. |

## Residual risks and configuration

- Exact private codes are bearer offers. Use random high-entropy values. Do not expose codes in analytics or proxy logs. Updated clients use POST for validation. Redact legacy `/api/promo/:code` access logs. Eligibility feedback can reveal that a submitted phone has reached a promotion limit.
- Guest checkout uses the supplied normalized phone. An authenticated customer also has an account identifier. A different unverified guest number can represent a different customer. High-value identity-bound offers need a verified-only policy if stronger assurance is required.
- All existing administrators share permissions, including financial data. Restrict membership accordingly. Revisit owner roles before adding lower-trust staff. Request throttles in each process need a shared enforcement layer for a multi-instance rollout.
- Protect local databases, backups, environment files and signing files. Keep `SESSION_SECRET` stable and private. Never enable mock providers on the release service. Restrict public Google browser credentials by origin and API. OTP, provider keys and connection strings must stay out of logs.
- Test releases with the original certificate on actual Android devices. A checksum of an unsigned build must never be entered as signed release metadata.
- No real SMS, remote push, production database action, release upload or remote Git write was used. See [open items](TODO.md).
