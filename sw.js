"use strict";
// Newest files when online, saved copy when offline or slow. Your data is not kept here.
const CACHE = "bulk-shell-7";
const FILES = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "config.js",
  "skincare.js",
  "skincare_routine_v1_6.json",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "barlow-400.woff2",
  "barlow-500.woff2",
  "barlow-600.woff2",
  "rajdhani-600.woff2",
  "rajdhani-700.woff2"
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "no-cache" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("bulk-shell-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = () => cache.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === "navigate" ? cache.match("index.html") : undefined));
    const net = fetch(e.request.url, { cache: "no-cache" }).then((r) => { if (r.ok) cache.put(url.origin + url.pathname, r.clone()); return r; });
    net.catch(() => {});
    try {
      const first = await Promise.race([net, new Promise((r) => setTimeout(r, 3000))]);
      if (first && first.ok) return first;
      return (await saved()) || (await net);
    } catch (err) { return (await saved()) || Response.error(); }
  })());
});