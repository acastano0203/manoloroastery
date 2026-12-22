// La app siempre se trae de internet, así nadie queda con una versión vieja.
// Lo único guardado es la página de «sin conexión». Si la cambias, sube el número.
const CACHE = 'don-manolo-1'
const SIN_CONEXION = '/sin-conexion.html'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([SIN_CONEXION, '/logo.png'])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match(SIN_CONEXION)))
  } else if (new URL(e.request.url).pathname === '/logo.png') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/logo.png')))
  }
})
