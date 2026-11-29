// Heed service worker: app shell offline. Notes live in IndexedDB, so nothing here touches them.
const CACHE = "heed-v1";
const SHELL = ["/app", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// The page posts the URLs it already loaded, so the very first visit is enough to work offline.
self.addEventListener("message", (e) => {
  const urls = e.data && e.data.cache;
  if (Array.isArray(urls)) e.waitUntil(caches.open(CACHE).then((c) => Promise.all(urls.map((u) => c.add(u).catch(() => {})))));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    // network first so updates arrive; offline falls back to the cached page (any /app?... maps to /app)
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && url.pathname === "/app") {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put("/app", copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(req, { ignoreSearch: true })) || (await caches.match("/app"))),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|woff2|webmanifest)$/.test(url.pathname)) {
    // hashed or rarely-changing assets: cache first
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
