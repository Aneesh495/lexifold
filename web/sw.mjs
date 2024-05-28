const cacheName = 'lexifold-v1-__BUILD_REVISION__';
const shell = ['/', '/web/index.html', '/web/style.css', '/web/studio.mjs', '/web/explorer.mjs',
  '/web/mark.svg', '/web/solver-worker.mjs', '/src/feedback.mjs', '/src/host.mjs', '/src/mask.mjs',
  '/src/model.mjs', '/src/pack.mjs', '/src/policy.mjs', '/src/search.mjs', '/src/snapshot.mjs'];
for (const locale of ['en-US', 'en-GB']) {
  for (let length = 3; length <= 8; length++) shell.push(`/data/${locale}-${length}.json`);
}
const optional = ['/docs/solver.md', '/docs/corpus.md', '/evidence/proof.json', '/evidence/summary.json'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(shell);
    await Promise.allSettled(optional.map(file => cache.add(file)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('lexifold-v1-') && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.search
      || ![...shell, ...optional].includes(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    } catch {
      return await cache.match(event.request) ?? new Response('Open Lexifold online once to install this asset.', { status: 503 });
    }
  })());
});
