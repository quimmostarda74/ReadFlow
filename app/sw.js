/* ReadFlow: service worker. Faz a app funcionar sem rede e atualizar-se sozinha quando publicas uma versão nova no GitHub.
   Como funciona: cada versão tem a sua própria «gaveta» (cache). Quando há uma versão nova, é descarregada em segundo plano e fica à espera;
   a app mostra «Nova versão pronta» e a pessoa escolhe quando a ativar (ou ativa-se na abertura seguinte). */
importScripts('js/changelog.js');                         // define self.RF.changelog.current (a versão)
const VERSION = (self.RF && self.RF.changelog && self.RF.changelog.current) || 'dev';
const CACHE = 'readflow-' + VERSION;
const EXTRA = ['manifest.webmanifest', 'icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];
// os ficheiros da app são os que o index.html referencia (assim um ficheiro novo entra sozinho, sem lista para manter)
const assetsOf = (html) => [...html.matchAll(/(?:src|href)="([^"#?]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|data:|\/\/|mailto:)/.test(u));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const res = await fetch('index.html', { cache: 'reload' });
    if (!res.ok) throw new Error('index.html ' + res.status);
    const html = await res.clone().text();
    await cache.put('index.html', res.clone()); await cache.put('./', res);
    const urls = [...new Set(assetsOf(html).concat(EXTRA))];
    await Promise.all(urls.map(async (u) => {
      try { const r = await fetch(u, { cache: 'reload' }); if (r.ok) await cache.put(u, r); }
      catch (e) { if (!EXTRA.includes(u)) throw e; }       // um ficheiro da app que falte impede a instalação; os extras não
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('readflow-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const d = event.data || {};
  if (d.type === 'skip') self.skipWaiting();
  if (d.type === 'version' && event.ports && event.ports[0]) event.ports[0].postMessage(VERSION);
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;         // Supabase, Google, etc.: sempre da rede
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try { const res = await fetch(req); if (res.ok) cache.put(req, res.clone()); return res; }
    catch (e) { if (req.mode === 'navigate') { const idx = await cache.match('index.html'); if (idx) return idx; } throw e; }
  })());
});
