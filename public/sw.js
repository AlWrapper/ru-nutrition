// RU Eats service worker: app shell + last-loaded menus available offline.
const VERSION = "v2";
const SHELL = `ru-eats-shell-${VERSION}`;
const RUNTIME = `ru-eats-runtime-${VERSION}`;
const PRECACHE = [
  "/",
  "/search",
  "/plan",
  "/art/logo.svg",
  "/art/hero.svg",
  "/art/stations.svg",
  "/art/empty.svg",
  "/icons/icon-192.png",
  "/data/index.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, RUNTIME].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(RUNTIME);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit =
      (await caches.match(request)) ||
      (await caches.match(request, { ignoreSearch: true })) ||
      (fallbackUrl && (await caches.match(fallbackUrl)));
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) (await caches.open(RUNTIME)).put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Immutable build assets, fonts and art: cache first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/art/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request));
    return;
  }
  // Menus: always try for fresh data, fall back to the last copy we saw.
  if (url.pathname.startsWith("/data/")) {
    event.respondWith(networkFirst(request));
    return;
  }
  // Pages (full loads and client-side navigation payloads).
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, url.pathname.startsWith("/search") ? "/search" : "/"));
    return;
  }
  event.respondWith(networkFirst(request));
});
