const CACHE_NAME = "docudecode-shell-v9";
const APP_SHELL = [
  "/",
  "/index.html",
  "/styles.css?v=9",
  "/app.js?v=9",
  "/manifest.json",
  "/icon.svg",
  "/pwa-192x192.png",
  "/apple-touch-icon.png",
  "/api/rules",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache dynamic AI, auth, admin, health, or large media endpoints except grounded /api/rules
  if ((url.pathname.startsWith("/api/") && url.pathname !== "/api/rules") || url.pathname.endsWith(".mp4")) {
    return;
  }

  // Network-first for HTML, CSS, JS, manifest, and /api/rules so UI & auth updates appear immediately
  const isCoreAsset =
    request.mode === "navigate" ||
    url.pathname === "/" ||
    url.pathname === "/index.html" ||
    url.pathname === "/styles.css" ||
    url.pathname === "/app.js" ||
    url.pathname === "/manifest.json" ||
    url.pathname === "/api/rules";

  if (isCoreAsset) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() =>
          caches.match(request).then((cached) =>
            cached || (request.mode === "navigate" ? caches.match("/index.html") : undefined)
          )
        )
    );
    return;
  }

  // Cache-first with background refresh for static icons/images
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
