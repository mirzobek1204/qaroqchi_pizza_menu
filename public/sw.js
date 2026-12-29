const CACHE = "qaroqchi-static-v31-2";
const ASSETS = [
  "/",
  "/base.css",
  "/shop.css",
  "/common.js",
  "/maps.js",
  "/address.js",
  "/checkout.css",
  "/assets/icons.svg",
  "/assets/manrope.woff2",
  "/assets/outfit-latin-wght-normal.woff2",
  "/pwa.js",
  "/shop.js",
  "/manifest.webmanifest",
  "/assets/logo.webp",
  "/assets/icon-192.png",
  "/assets/icon-512.png",
  "/assets/banner.webp",
  "/assets/dm-sans-latin-wght-normal.woff2",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(
          ASSETS.map((url) => new Request(url, { cache: "reload" })),
        ),
      ),
  );
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith("qaroqchi-static-") && key !== CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET")
    return;
  if (
    (!ASSETS.includes(url.pathname) &&
      !url.pathname.startsWith("/assets/food/") &&
      !url.pathname.startsWith("/assets/leaflet/") &&
      !url.pathname.startsWith("/assets/small/")) ||
    (url.search && event.request.mode !== "navigate") ||
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/uploads/")
  )
    return;
  event.respondWith(
    (event.request.mode === "navigate"
      ? fetch(event.request).catch(() => caches.match("/"))
      : caches.match(event.request)
    ).then(
      (cached) =>
        cached ||
        fetch(event.request)
          .then((response) => {
            if (
              response.ok &&
              ["script", "style", "image", "font"].includes(
                event.request.destination,
              )
            ) {
              const copy = response.clone();
              caches
                .open(CACHE)
                .then((cache) => cache.put(event.request, copy));
            }
            return response;
          })
          .catch(() =>
            event.request.mode === "navigate"
              ? caches.match("/")
              : Response.error(),
          ),
    ),
  );
});
