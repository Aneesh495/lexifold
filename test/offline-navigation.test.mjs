import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const worker = readFileSync(new URL('../web/sw.mjs', import.meta.url), 'utf8');
const root = 'https://example.test/lexifold/';
const appShell = 'cached studio';

function simulate(url, mode = 'navigate', method = 'GET') {
  const callbacks = new Map();
  const cached = [];
  const online = [];
  runInNewContext(worker, {
    URL, Response,
    self: {
      registration: { scope: root },
      addEventListener: (name, callback) => callbacks.set(name, callback),
    },
    caches: {
      open: async () => ({
        match: async (key) => { cached.push(key); return key === root ? appShell : undefined; },
      }),
    },
    fetch: async request => { online.push(request.url); throw Error('offline'); },
  });
  let response;
  callbacks.get('fetch')({
    request: { url, mode, method }, respondWith: promise => { response = promise; },
  });
  return { response, cached, online };
}

test('a bookmarked query on the offline app route uses the installed shell', async () => {
  const bookmark = root + '?from=bookmarks&label=study';
  const attempt = simulate(bookmark);
  assert.equal(await attempt.response, appShell);
  assert.deepEqual(attempt.online, [bookmark]);
  assert.deepEqual(attempt.cached, [root]);
});

test('query variants on assets, other routes, or other origins are not intercepted', () => {
  for (const [url, mode, method] of [
    [root + 'src/feedback.mjs?v=2', 'cors', 'GET'],
    [root + '?from=script', 'cors', 'GET'],
    [root + '?from=form', 'navigate', 'POST'],
    [root + 'unknown?from=bookmark', 'navigate', 'GET'],
    ['https://other.test/lexifold/?from=bookmark', 'navigate', 'GET'],
  ]) {
    assert.equal(simulate(url, mode, method).response, undefined);
  }
});
