const CACHE = "qaroqchi-static-v23-8";
const ASSETS = [
  "/",
  "/base.css",
  "/shop.css",
  "/common.js",
  "/maps.js",
  "/assets/icons.svg",
  "/pwa.js",
  "/shop.js",
  "/manifest.webmanifest",
  "/assets/logo.webp",
  "/assets/banner.webp",
  "/assets/outfit-latin-wght-normal.woff2",
  "/assets/dm-sans-latin-wght-normal.woff2",
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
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
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/uploads/")
  )
    return;
  event.respondWith(
    caches.match(event.request).then(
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
          .catch(() => caches.match("/")),
    ),
  );
});
