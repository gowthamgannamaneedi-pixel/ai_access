// Fresh files when there is a connection, saved ones when there is not or it is too slow.
// Bills and products are not handled here: see js/store.js.
const CACHE = 'quickbill-8';
const PHOTOS = 'qb-photos'; // Emptied when somebody signs out: see js/store.js.
const FILES = [
  '/', '/manifest.json', '/css/app.css', '/assets/logo.svg', '/assets/icon-192.png', '/assets/icon-512.png', '/assets/icon-maskable.png',
  '/js/theme.js', '/js/main.js', '/js/api.js', '/js/store.js', '/js/cart.js', '/js/open-bills.js', '/js/business.js', '/js/plans.js', '/js/kitchen.js', '/js/bill.js', '/js/ui.js', '/js/i18n.js',
  '/js/receipt.js', '/js/pictures.js', '/js/photos.js', '/js/scanner.js', '/js/voice.js',
  '/js/views/sell.js', '/js/views/board.js', '/js/views/payment.js', '/js/views/products.js', '/js/views/customers.js', '/js/views/sales.js',
  '/js/views/reports.js', '/js/views/settings.js', '/js/views/plan.js', '/vendor/qrcode.js', '/vendor/html5-qrcode.min.js',
  ...[400, 600, 700].flatMap((w) => ['mukta-latin', 'mukta-latin-ext', 'mukta-devanagari', 'hind-guntur-telugu', 'mukta-malar-tamil'].map((f) => `/fonts/${f}-${w}-normal.woff2`)),
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== PHOTOS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

/** A product photo never changes at the same address, so the saved copy is always right. */
async function photo(request, url) {
  const cache = await caches.open(PHOTOS);
  const saved = await cache.match(request);
  if (saved) return saved;
  const res = await fetch(request);
  if (res.ok) {
    await cache.delete(url.pathname, { ignoreSearch: true });
    await cache.put(request, res.clone());
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (/^\/api\/products\/[^/]+\/photo$/.test(url.pathname)) { event.respondWith(photo(request, url)); return; }
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return;
  const key = request.mode === 'navigate' ? '/' : url.pathname;
  const fresh = fetch(request).then((res) => {
    if (res.ok && !res.redirected) {
      const copy = res.clone();
      event.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy)));
    }
    return res;
  });
  const slow = new Promise((resolve) => { setTimeout(resolve, 3000); });
  event.respondWith((async () => {
    const res = await Promise.race([fresh, slow]).catch(() => null);
    return res || (await caches.match(key)) || fresh;
  })());
  event.waitUntil(fresh.catch(() => {}));
});
