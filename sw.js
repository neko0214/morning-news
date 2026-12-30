// 새 파일을 먼저 받고, 인터넷이 안 되면 저장해 둔 것을 쓴다
const C = "morning-13", FILES = ["./", "index.html", "style.css", "data.js", "songs.js", "map.js", "cards.js", "app.js", "icon.svg", "icon.png", "icon-192.png", "manifest.webmanifest"];
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("morning-") && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url), font = /jsdelivr\.net|fonts\.g/.test(u.host);
  if (e.request.method !== "GET" || (u.origin !== location.origin && !font)) return;
  const save = r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; };
  if (font) e.respondWith(caches.match(e.request).then(h => h || fetch(e.request).then(save)));
  else e.respondWith(fetch(e.request.mode === "navigate" ? e.request.url : e.request, { cache: "no-cache" }).then(save).catch(() => caches.match(e.request, { ignoreSearch: true }).then(h => h || Response.error())));
});
