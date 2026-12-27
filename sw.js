// Deixa o aplicativo abrir sem internet. Com internet, sempre busca a versão nova.
// Só guarda os arquivos do site e a fonte: login e lançamentos nunca passam por aqui.
const CACHE = 'financas-app';
const FILES = ['./', 'config.js', 'css/style.css', 'icon.svg', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/core.js', 'js/views.js', 'js/icons.js', 'js/cloud.js', 'js/sync.js'];
const FILE_URLS = new Set(FILES.map(f => new URL(f, self.registration.scope).href));
const FONTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll([...FILE_URLS].map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function fresh(key) {
  const cache = await caches.open(CACHE);
  const net = fetch(key, { cache: 'no-cache' }).then(async r => { if (r.ok) await cache.put(key, r.clone()); return r; });
  net.catch(() => {});
  const slow = new Promise(r => setTimeout(r, 4000)).then(() => cache.match(key));
  try { const r = await Promise.race([net, slow]); return r && r.ok ? r : (await cache.match(key)) || net; }
  catch { return (await cache.match(key)) || Response.error(); }
}
async function font(req) {
  const cache = await caches.open(CACHE), hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') await cache.put(req, r.clone());
  return r;
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url), clean = url.origin + url.pathname;
  if (FONTS.includes(url.origin)) return e.respondWith(font(e.request));
  if (FILE_URLS.has(clean)) return e.respondWith(fresh(clean));
  if (e.request.mode === 'navigate' && clean === self.registration.scope + 'index.html') e.respondWith(fresh(self.registration.scope));
});
