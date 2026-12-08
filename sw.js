const scope = new URL(self.registration.scope);
const prefix = `observatori-bitcoin:${scope.pathname}:`;
const cacheName = `${prefix}v3`;
const assets = ["./", "style.css", "app.js", "chart.js", "data.js", "history.json", "manifest.webmanifest", "icon-192.png", "icon-512.png"]
  .map((path) => new URL(path, scope).href);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assets.map((path) => new Request(path, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== scope.origin) return;
  if (event.request.mode === "navigate" && [scope.pathname, scope.pathname + "index.html"].includes(url.pathname)) {
    event.respondWith(fetch(event.request).catch(async () => (await caches.open(cacheName)).match(scope.href)));
  } else if (assets.includes(url.href)) {
    event.respondWith((async () => (await (await caches.open(cacheName)).match(url.href)) || fetch(event.request))());
  }
});
