// Service worker: keeps the app usable with no internet.
const CACHE = 'coopone-v3';
const FILES = ['./', './index.html', './styles.css', './app.js', './lib/qrcode.min.js', './lib/jsQR.min.js', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './fonts/THSarabunNew.ttf', './fonts/THSarabunNew-Bold.ttf', './fonts/PlexThai-thai-400.woff2', './fonts/PlexThai-thai-500.woff2', './fonts/PlexThai-thai-600.woff2', './fonts/PlexThai-thai-700.woff2', './fonts/PlexThai-latin-400.woff2', './fonts/PlexThai-latin-500.woff2', './fonts/PlexThai-latin-600.woff2', './fonts/PlexThai-latin-700.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates arrive when online), cache as fallback when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
