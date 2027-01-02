// Giữ app mở được khi trường không có mạng. Có mạng thì luôn lấy bản mới nhất.

const CACHE = 'ta-report-v9';
const SHELL = [
  './', './app.css', './manifest.webmanifest', './icons/ican-192.png', './icons/ican.svg',
  './js/theme.js', './js/app.js', './js/ui.js', './js/text.js', './js/db.js', './js/settings.js', './js/photo.js', './js/export.js',
  './js/xlsx.js', './js/schedule.js', './js/schedule-store.js', './js/schedule-panel.js', './js/pay.js', './js/pay-screen.js',
];
const NETWORK_WAIT_MS = 2500;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

async function respond(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  const network = fetch(request).then((res) => {
    if (res.ok) cache.put(request, res.clone());
    return res;
  });
  if (!cached) return network;
  const wait = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT_MS, cached));
  return Promise.race([network.catch(() => cached), wait]);
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith(respond(event.request));
});
