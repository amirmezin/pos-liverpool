// Permite abrir el POS sin internet. Guarda la app y el motor de
// reconocimiento facial; los datos (/api) nunca pasan por aquí.
// server.js sustituye __VERSION__ y __MOTOR__ al servirlo.
const APP = 'pos-app-__VERSION__', MOTOR = 'pos-motor-__MOTOR__';
const ARCHIVOS = ['/', '/entorno.js', '/manifest.json', '/icon-192.png', '/icon-512.png', '/css/fuentes.css', '/css/app.css',
  '/fonts/nunito-latin-wght-normal.woff2', '/fonts/nunito-latin-ext-wght-normal.woff2', '/js/iconos.js', '/js/datos.js', '/js/rostro.js', '/js/app.js'];
const R = '/vendor/rostro/';
const ROSTRO = [R + 'dist/face-api.esm.js', R + 'wasm/tfjs-backend-wasm.wasm', R + 'wasm/tfjs-backend-wasm-simd.wasm', R + 'wasm/tfjs-backend-wasm-threaded-simd.wasm']
  .concat(['tiny_face_detector_model', 'face_landmark_68_model', 'face_recognition_model'].flatMap((m) => [R + 'model/' + m + '-weights_manifest.json', R + 'model/' + m + '.bin']));

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const a = await caches.open(APP); await a.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' })));
    const m = await caches.open(MOTOR);
    for (const u of ROSTRO) if (!await m.match(u)) await m.add(u);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (/^pos-(app|motor)-/.test(k) && k !== APP && k !== MOTOR) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Con internet siempre gana lo publicado; si no contesta en 4 s, lo guardado.
async function redPrimero(req, clave) {
  const c = await caches.open(APP), guardado = await c.match(clave);
  const red = fetch(req).then((r) => { if (r.ok) c.put(clave, r.clone()); return r; });
  if (!guardado) return red;
  red.catch(() => {});
  const limite = new Promise((ok) => setTimeout(() => ok(null), 4000));
  try { const r = await Promise.race([red, limite]); return r && r.status < 500 ? r : guardado; } catch (err) { return guardado; }
}
async function cachePrimero(req, clave) {
  const c = await caches.open(MOTOR), guardado = await c.match(clave);
  if (guardado) return guardado;
  const r = await fetch(req); if (r.ok) c.put(clave, r.clone()); return r;
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (ROSTRO.includes(u.pathname)) e.respondWith(cachePrimero(e.request, u.pathname));
  else if (ARCHIVOS.includes(u.pathname)) e.respondWith(redPrimero(e.request, u.pathname));
});
