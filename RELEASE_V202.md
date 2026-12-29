# Qaroqchi Pizza — Android 2.0.2 (build 6) / Web delivery update

## Behavior
- Restaurant position: 41.687210, 60.739834. Satellite default with ordinary-map fallback.
- Checkout pin selects delivery destination independently of GPS. Reverse lookup refreshes address; incomplete geocoding remains editable.
- Public, active campaigns displayed above the promo entry; server validates eligibility/phone usage.
- New orders alarm repeats until all pending orders are accepted or cancelled, not just viewed.
- Delivery quotes use road distance on the server, never client-provided distance. Order creation revalidates the fee and route, and saves distance. Defaults for existing production settings: base 5,000 UZS, 2,500 UZS per started km, maximum 10 km, free from 80,000 UZS after product discounts (before loyalty bonus). Admin can change these in Settings.
- Android 2.0.2 loads live storefront assets from Render instead of hard-coded bundled assets. Native updates still require a signed APK.
- Existing app 2.0.1 loads bundled JS and cannot calculate the new delivery fee. Do NOT merge to the Render auto-deploy branch until compatible signed APK is built and rollout coordinated.

## Deployment prerequisites
- Public Nominatim fallback is for explicit search/reverse only; no autocomplete. Use an operator-managed Photon-compatible GEOCODER_URL for production traffic and autocomplete. Public service availability and house coverage are not guaranteed.
- ROUTER_URL configures an OSRM-compatible driving endpoint. Default: https://routing.openstreetmap.de/routed-car (public server, subject to availability and usage limits). Use a suitable hosted or self-managed service for production. Routes that cannot be verified fail safely instead of charging a guessed amount.
- Satellite fallback uses the attributed Esri World Imagery service, subject to provider usage terms. Verify availability and licensing for restaurant use before release.
- PostgreSQL migration 005 is additive. Existing production release startup checks previous schema checksums before upgrading.
- Existing Android signer is required. Run android/build.sh or build-windows.js with the original signing keystore/password, not a new key. The pinned certificate SHA-256 is verified. Alternatively configure repository environment android-release with QP_ANDROID_KEYSTORE_BASE64 and QP_ANDROID_KEYSTORE_PASSWORD, then manually run Signed Android release. The workflow produces a draft release, not an automatic customer update.
- Test signed APK on a physical phone, validate live route/geocoding and mobile keyboard, then coordinate Render deployment and admin update activation. No production changes should be made before readiness.
