import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const serve = (mount) => spawnSync(process.execPath, ['tools/serve.mjs'], {
  cwd: root, encoding: 'utf8', timeout: 5000, env: { ...process.env, PORT: '0', LEXIFOLD_MOUNT: mount },
});

test('the server rejects an invalid LEXIFOLD_MOUNT with one error line', () => {
  for (const mount of ['bad/path', 'lexifold', '/', '/a b', '/a/']) {
    const result = serve(mount);
    assert.equal(result.status, 1, JSON.stringify(mount));
    assert.equal(result.stderr.trim().split('\n').length, 1, result.stderr);
    assert.match(result.stderr, /Invalid LEXIFOLD_MOUNT/);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
  }
});
