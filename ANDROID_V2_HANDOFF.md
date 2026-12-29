# Qaroqchi Pizza — Android 2.0.0 / active order guard
Base commit: 3ba192fc21c7e0e27f95a36e50801d846997930a.

## Implemented
- One nonterminal order per authenticated customer across separate sessions, and per guest cookie session. Independent guests are not identified by their unverified phone numbers.
- The check follows idempotent receipt recovery inside the existing SQLite immediate transaction / PostgreSQL schema advisory-lock transaction. A rejected creation returns HTTP 409, code ACTIVE_ORDER, activeOrderId, and does not modify promo, bonus, order counters, or financial records.
- Checkout shows existing order and tracking action, disables final confirmation until the order finishes, and retains cart. SSE refreshes it. Existing orders are retained, including legacy duplicates. No schema changes required.
- Android package com.qaroqchipizza.app, versionName 2.0.0, versionCode 4, minSdk 24 / targetSdk 35. The bundled storefront was rebuilt; existing WebView, outage fallback, update signature checking and foreground notifications remain.
- New permanent signing identity was created after owner approval. Old signing identity is unavailable. Never delete or regenerate the new key. The APK will not upgrade over 1.x; users must uninstall 1.x and install 2.0.0 once. Subsequent releases must use the same signer. The public certificate fingerprint is pinned in android/signing-certificate.sha256. The private backup is separate from source.
- Android build verified package, version, zip alignment, signing schemes v2/v3, and signer SHA-256. APK SHA-256: 231868c75eea5333f152cdf92d31af7267dde368c95f7f72978e5b5674664ffb.

## Verification
- Isolated SQLite API tests 38/38: concurrent distinct keys on same account across sessions, same-key retry, cancellation, completion, guest session conflicts, independent guests, existing regressions.
- npm run build and npm run lint passed.
- Isolated PostgreSQL 17.12 API tests 38/38 passed, including concurrent active-order guard. The disposable server was stopped. No production database queries or changes performed.
- Chromium headless E2E passed: red active order indicator, duplicate rejection, checkout notice, disabled final confirmation, refresh persistence, terminal status re-enabling checkout, and reduced motion. Existing V3.0 browser workflow also passed (promo, checkout, tracking, reorder, hours, loyalty, combo, expense).
- Physical Android installation not yet tested. Firebase background push is not configured.
- Production WebView still uses the currently deployed Render storefront until this patch is deployed. The local one-active-order rule becomes effective in production only after backend deployment.
- No GitHub push, Render deployment, real order creation, production changes or update activation were performed.

## Apply and release
Download the patch and run in the Windows repository on the base commit (first ensure clean worktree):
  git apply --check path/to/Qaroqchi-Pizza-v2.0.0-source.patch
  git apply path/to/Qaroqchi-Pizza-v2.0.0-source.patch
  npm ci
  npm run build
  npm run lint
  npm test
Use isolated PostgreSQL to rerun test suite, then test signed APK on a physical Android device before distribution.
The existing Render release branch auto-deploys on push. Review and approve before committing/pushing it. Run health/read-only checks after deployment. Activate the app release in admin only after real-device acceptance.
For future builds, use the existing Windows or Linux Android SDK build script, with JAVA_HOME (Windows), ANDROID_JAR (SDK 35), BUILD_TOOLS, KEYSTORE and PASS_FILE pointing to your securely stored files. A new signature is not allowed.
