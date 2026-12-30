// Полная локальная копия программы. Список файлов и версию пишет tools/build.mjs.
importScripts('precache.js');
const NAME = 'olleng-' + self.BUILD.id;
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(NAME), f = [...self.BUILD.files];
  // Небольшими порциями, чтобы не упасть на слабой сети
  while (f.length) await Promise.all(f.splice(0, 12).map(async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u); await c.put(u, r); }));
})()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('olleng-') && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', e => e.data === 'skip' && self.skipWaiting());
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => { const c = await caches.open(NAME); return await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('./')) || fetch(e.request); })());
});
