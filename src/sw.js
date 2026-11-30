// Keeps the last copy of the app and the song list, so the songbook still opens with no connection.
// The network is always tried first; the saved copy is only used when that fails.
const SHELL = 'songbook-shell-v1', DATA = 'songbook-data-v1';
self.addEventListener('install', e => {
  // Each file is fetched on its own, so one that is missing cannot stop the rest from being kept.
  const keep = ['./', 'chords.js', 'fflate.min.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'apple-touch-icon.png'];
  e.waitUntil(caches.open(SHELL).then(c => Promise.all(keep.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const store = url.pathname.indexOf('/api/') >= 0 ? DATA : SHELL;
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(store).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || Response.error())));
});
