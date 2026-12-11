const scope = new URL(self.registration.scope);
const prefix = `lexifold-v2:${scope.pathname}:`;
const cacheName = prefix + '__BUILD_REVISION__';
const assetUrl = path => new URL(path.slice(1), scope).href;
const shell = ['/', '/web/index.html', '/web/style.css', '/web/studio.mjs', '/web/explorer.mjs',
  '/web/mark.svg', '/web/solver-worker.mjs', '/src/feedback.mjs', '/src/host.mjs', '/src/mask.mjs',
  '/src/model.mjs', '/src/pack.mjs', '/src/policy.mjs', '/src/search.mjs', '/src/snapshot.mjs'];
for (const locale of ['en-US', 'en-GB']) {
  for (let length = 3; length <= 8; length++) shell.push(`/data/${locale}-${length}.json`);
}
const optional = ['/docs/solver.md', '/docs/corpus.md', '/evidence/proof.json', '/evidence/summary.json'];
const allowed = new Set(shell.concat(optional).map(assetUrl));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(shell.map(assetUrl));
    await Promise.allSettled(optional.map(file => cache.add(assetUrl(file))));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if ((key.startsWith(prefix) && key !== cacheName)
          || (scope.pathname === '/' && key.startsWith('lexifold-v1-'))) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== scope.origin) return;
  const appNavigation = event.request.mode === 'navigate' && url.pathname === scope.pathname;
  if (!appNavigation && (url.search || !allowed.has(url.href))) return;
  const cacheKey = appNavigation ? scope.href : event.request;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(event.request);
      if (response.ok && !url.search) await cache.put(cacheKey, response.clone());
      return response;
    } catch {
      return await cache.match(cacheKey) ?? new Response('Open Lexifold online once to install this asset.', { status: 503 });
    }
  })());
});
