// Alles für den Offline-Betrieb vorhalten. Bei jeder Änderung an der App STAND erhöhen.
const VORNE = "zeiten-app-";   // nur eigene Zwischenspeicher anfassen, die Adresse teilen sich mehrere Apps
const STAND = VORNE + "2";
const DATEIEN = ["./", "index.html", "style.css", "app.js", "logik.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => e.waitUntil(
  caches.open(STAND).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((n) => Promise.all(n.filter((x) => x.startsWith(VORNE) && x !== STAND).map((x) => caches.delete(x))))
    .then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(STAND), treffer = await c.match(e.request, { ignoreSearch: true });
    if (treffer) return treffer;
    const antwort = await fetch(e.request);   // Hat der Browser den Zwischenspeicher geleert, füllt er sich hier wieder
    if (antwort.ok && e.request.url.startsWith(self.registration.scope)) e.waitUntil(c.put(e.request, antwort.clone()));
    return antwort;
  })());
});
