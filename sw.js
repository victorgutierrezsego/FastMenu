// Permite usar la app sin conexión. Responde con la copia guardada y la
// actualiza en segundo plano: los cambios publicados se ven al reabrir la app.
const CACHE = 'fastmenu-v2';
const FILES = [
  './', 'styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/store.js', 'js/document.js',
  'img/logo.png', 'img/menu-fondo.jpg', 'img/carta-fondo.jpg',
  'img/titulo-1.png', 'img/titulo-2.png', 'img/titulo-3.png',
  'fonts/DMSans-Regular.ttf', 'fonts/Cardo-Bold.ttf', 'fonts/OoohBaby.ttf',
  'fonts/CrimsonText-Regular.ttf', 'fonts/CrimsonText-Italic.ttf', 'fonts/CrimsonText-Bold.ttf',
  'img/icon-192.png', 'img/icon-512.png',
  'img/icon-maskable-512.png', 'img/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fastmenu-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const key = request.mode === 'navigate' ? './' : request;
  const fresh = fetch(request.url, { cache: 'no-cache' }).then(async (res) => {
    if (res.ok) await (await caches.open(CACHE)).put(key, res.clone());
    return res;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.open(CACHE).then((c) => c.match(key)).then((hit) => hit || fresh));
});
