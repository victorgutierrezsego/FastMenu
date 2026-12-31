// Permite usar la app sin conexión. Al publicar un cambio hay que subir el
// número de versión aquí y en todos los «?v=»: así el móvil descarga juntos
// los archivos nuevos y nunca mezcla dos versiones.
const CACHE = 'fastmenu-v10';
const FILES = [
  './', 'styles.css?v=10', 'manifest.webmanifest',
  'js/app.js?v=10', 'js/store.js?v=10', 'js/document.js?v=10',
  'js/designs.js?v=10', 'js/motion.js?v=10', 'js/transfer.js?v=10',
  'img/logo.png', 'img/menu-fondo.jpg', 'img/carta-fondo.jpg',
  'img/titulo-1.png', 'img/titulo-2.png', 'img/titulo-3.png',
  'fonts/DMSans-Regular.ttf', 'fonts/Cardo-Bold.ttf', 'fonts/OoohBaby.ttf',
  'fonts/CrimsonText-Regular.ttf', 'fonts/CrimsonText-Italic.ttf', 'fonts/CrimsonText-Bold.ttf',
  'img/icon-192.png', 'img/icon-512.png',
  'img/icon-maskable-512.png', 'img/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fastmenu-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // En el ordenador de pruebas se usan siempre los archivos recién guardados
  const testing = ['localhost', '127.0.0.1'].includes(location.hostname);
  const key = request.mode === 'navigate' ? './' : request;
  const saved = () => caches.open(CACHE).then((c) => c.match(key));
  e.respondWith(testing
    ? fetch(request.url, { cache: 'no-cache' }).catch(saved)
    : saved().then((hit) => hit || fetch(request)));
});