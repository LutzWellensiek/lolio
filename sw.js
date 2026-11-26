"use strict";
const cacheName = "folio-static-v4";
const core = [
  "./", "./index.html", "./style.css", "./app.js", "./engine.js", "./modes.js", "./notation.js",
  "./inter.woff2", "./plex-mono.woff2", "./symbols.woff",
  "./math.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"
];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(core)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith("folio-static-") && key !== cacheName).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const {request} = event;
  if (request.method !== "GET") return;
  const urls = core.map(path => new URL(path, self.registration.scope).href);
  if (request.mode === "navigate" && new URL(request.url).href.startsWith(self.registration.scope)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match("./index.html")).then(hit => hit || fetch(request)));
  } else if (urls.includes(request.url)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(request)).then(hit => hit || fetch(request)));
  }
});
