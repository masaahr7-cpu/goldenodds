const CACHE_NAME = "goldenodds-web-v26";
const SHELL_ASSETS = [
  "/",
  "/index.html",
  "/styles.css",
  "/icons.js",
  "/config.js",
  "/dom.js",
  "/live-feed.js",
  "/services/teamRatings.js",
  "/services/liveScores.js",
  "/golden-ai.js",
  "/slip-service.js",
  "/views.js",
  "/app.js",
  "/manifest.json",
  "/favicon.ico",
  "/icons/favicon-64.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/golden-ai-avatar.svg"
];

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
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
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Only handle same-origin requests; never intercept API endpoints or Firebase Auth /__/ handler routes.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/__/") || url.pathname.startsWith("/api/")) return;

  // Navigation requests (clean URLs like /live, /paste-slip, /slip/...) -> network first, offline shell fallback
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/index.html", copy));
          }
          return res;
        })
        .catch(() => caches.match("/index.html").then((hit) => hit || caches.match("/")))
    );
    return;
  }

  // Static shell assets -> cache first with background refresh
  event.respondWith(
    caches.match(req).then((cached) => {
      const netFetch = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || netFetch;
    })
  );
});
