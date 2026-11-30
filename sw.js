// Service worker de GearCalc: l'aplicació funciona sense connexió.
// Fitxers propis: primer la xarxa (per rebre les versions noves) i, si no n'hi ha, la memòria cau.
// Sempre es comprova amb el servidor si han canviat, sense refiar-se de la memòria cau HTTP del
// navegador (GitHub Pages: 10 minuts), que podria barrejar fitxers de versions diferents.
// Chart.js (CDN): primer la memòria cau.
const VERSIO = 'gearcalc-v7';
const FITXERS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'models.json',
  'css/styles.css',
  'css/lletra/TikTokSans.woff2',
  'js/ui.js',
  'js/geometry.js',
  'js/flexio.js',
  'js/capacitat.js',
  'js/models.js',
  'js/generacio.js',
  'js/charts.js',
  'js/configuracio.js',
  'js/pdf.js',
  'js/vendor/jspdf.umd.min.js',
  'js/vendor/dejavu-sans.js',
  'icones/icona-app.svg',
  'icones/icona-192.png',
  'icones/icona-512.png',
  'icones/icona-maskable-192.png',
  'icones/icona-maskable-512.png',
  'icones/apple-touch-icon.png',
];
const CDN = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js';

self.addEventListener('install', (ev) => {
  ev.waitUntil((async () => {
    const cau = await caches.open(VERSIO);
    await cau.addAll(FITXERS.map((f) => new Request(f, { cache: 'reload' })));
    try { await cau.add(new Request(CDN, { mode: 'cors' })); } catch { /* es desarà en el primer ús */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil((async () => {
    for (const clau of await caches.keys()) if (clau !== VERSIO) await caches.delete(clau);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (ev) => {
  const { request } = ev;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) ev.respondWith(primerXarxa(request));
  else if (request.url === CDN) ev.respondWith(primerCau(request));
});

async function primerXarxa(request) {
  const cau = await caches.open(VERSIO);
  try {
    const resposta = await fetch(request, { cache: 'no-cache' }); // revalida: 304 si no ha canviat
    if (resposta.ok) cau.put(request, resposta.clone());
    return senseCauHttp(resposta);
  } catch (err) {
    const desada = await cau.match(request, { ignoreSearch: true });
    if (desada) return senseCauHttp(desada);
    if (request.mode === 'navigate') {
      const inici = await cau.match('index.html');
      return inici ? senseCauHttp(inici) : Response.error();
    }
    throw err;
  }
}

/**
 * La mateixa resposta amb Cache-Control: no-cache. Si conservés el max-age del servidor, en
 * recarregar la pàgina el navegador podria reutilitzar-la de la seva memòria sense passar per aquí.
 */
function senseCauHttp(resposta) {
  if (!resposta.ok) return resposta; // errors i redireccions, tal com arriben
  const headers = new Headers(resposta.headers);
  headers.set('Cache-Control', 'no-cache');
  headers.delete('Expires');
  headers.delete('Content-Encoding'); // el cos ja està descomprimit
  headers.delete('Content-Length');
  return new Response(resposta.body, { status: resposta.status, statusText: resposta.statusText, headers });
}

async function primerCau(request) {
  const cau = await caches.open(VERSIO);
  const desada = await cau.match(request);
  if (desada) return desada;
  const resposta = await fetch(request);
  if (resposta.ok) cau.put(request, resposta.clone());
  return resposta;
}
