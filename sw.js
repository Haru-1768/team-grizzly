// Permite abrir la app sin señal en el gimnasio. Con internet siempre usa la versión más nueva.
const CACHE = 'team-grizzly';
const ARCHIVOS = [
  './', 'css/estilos.css', 'manifest.webmanifest', 'img/icono-192.png',
  'js/app.js', 'js/almacen.js', 'js/calculo.js', 'js/datos-demo.js', 'js/alumno.js', 'js/entrenador.js', 'js/util.js',
  'js/config.js', 'js/nube.js', 'js/cuenta.js', 'js/programar.js', 'js/fichas.js', 'js/descanso.js', 'js/respaldo.js', 'js/historial.js', 'js/marcas.js', 'js/excel.js', 'js/xlsx.js',
  'js/figuras.js', 'js/cuerpo.js', 'js/cajon.js', 'js/perfil.js', 'js/progreso.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const propia = new URL(e.request.url).origin === self.location.origin;
  if (e.request.method !== 'GET' || !propia) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((respuesta) => {
        if (respuesta.ok) {
          const copia = respuesta.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copia)));
        }
        return respuesta;
      })
      .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()),
  );
});
