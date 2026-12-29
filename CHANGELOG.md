# 3.1.0 · Android 2.0.3 (7) · 2026-12-29

2.0.3 endi 3.0 va 3.1 serverlari bilan ishlaydi. Avvalgi qurilmadagi buyurtmalarni ixtiyoriy o‘tkazish va chop etishda QR-kod yo‘qolishiga qarshi tekshiruv qo‘shildi.

## Avvalgi sessiya qaydlari

Manzil matni almashtirilganda eski koordinata bekor qilinadi. Masofali tarifda bepul yetkazish promokodi narx hisoblanishidan oldin tanlanadi. Profil sessiyasi boshqa oynalarda ham yopiladi. Aksiya xabarlari tanlovga bog‘landi. Android’da tizim panellari, kamera kesimi va klaviatura chekinishlari WebView konteyneriga qo‘llanadi. 004 → 005 tiklash va APK fayllarini Chrome’da tekshirish sinovlari qo‘shildi.

Sun’iy yo‘ldosh xaritasi, markaziy belgi, Google Routes, narx tasdig‘i, majburiy profil, tiklash kaliti, to‘rt ustunli buyurtmalar, vaqt va kechikishlar, xabarni tasdiqlash, operatsion arxiv va uch formatdagi QR-chek qo‘shildi.
---

# Changelog

## V3.0 · local candidate · 2026-12-29

### Customer ordering

- Added full-screen cart, delivery and confirmation steps with safe-area support, sticky totals, contact reuse, editable addresses, saved coordinates, optional instructions and COD confirmation.
- Added four-stage tracking, separate cancellation display, recovery, reorder review, combo contents and customer wallet history.
- Added a persisted active-order indicator to desktop and mobile navigation. Its SSE-backed count, red badge, periodic pulse and reduced-motion behavior are shared by Android's bundled storefront.
- Added public campaign carousel, conditions, countdown, copy, one-tap selection, dismissible announcements, availability explanations and ranked quotes.

### Admin and data

- Extended promo management with draft, schedule, pause, activation, expiry, archive, preview, separate visibility and announcement controls. Fixed stale refreshes and quota accounting on cancellation.
- Added Tashkent finance reports, CSV, campaign breakdowns, cost snapshots, expenses, bonus adjustments, bundle composition, calendars, full-refund accounting and single-play alerts.
- Added schema 004, relevant indexes, mock-only preview, stricter OTP attempt updates, and dependency fixes.

### Android and performance

- Advanced Android from 1.0.1 (2) to 1.0.2 (3). Updated transfer handling, retry and verification. Fixed Windows APK paths and added archive content checks.
- Merged optimized imagery and menu startup changes with address and order recovery. Added browser, API, offline transfer and performance checks.
- No production release was made. See [the test report](TEST_REPORT.md) for exact coverage.
