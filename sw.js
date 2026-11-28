// Service worker de GearCalc: l'aplicació funciona sense connexió.
// Fitxers propis: primer la xarxa (per rebre les versions noves) i, si no n'hi ha, la memòria cau.
// Chart.js (CDN): primer la memòria cau.
const VERSIO = 'gearcalc-v1';
const FITXERS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/styles.css',
  'js/ui.js',
  'js/geometry.js',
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
    await cau.addAll(FITXERS);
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
    const resposta = await fetch(request);
    if (resposta.ok) cau.put(request, resposta.clone());
    return resposta;
  } catch (err) {
    const desada = await cau.match(request, { ignoreSearch: true });
    if (desada) return desada;
    if (request.mode === 'navigate') return (await cau.match('index.html')) || Response.error();
    throw err;
  }
}

async function primerCau(request) {
  const cau = await caches.open(VERSIO);
  const desada = await cau.match(request);
  if (desada) return desada;
  const resposta = await fetch(request);
  if (resposta.ok) cau.put(request, resposta.clone());
  return resposta;
}
