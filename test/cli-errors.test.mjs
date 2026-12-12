import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (args, env = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 20000, env: { ...process.env, ...env } });

test('solve reports bad input with one error line and a failing exit status', () => {
  for (const args of [
    ['tiny', 'success', 'bogus'],
    ['nope'],
    ['tiny', 'bogus'],
    ['tiny', 'success', 'open', 'bogus'],
    ['tiny', 'success', 'open', 'uniform', 'missing.json'],
  ]) {
    const result = run(['tools/solve.mjs', ...args]);
    assert.equal(result.status, 1, args.join(' '));
    assert.equal(result.stderr.trim().split('\n').length, 1, result.stderr);
    assert.doesNotMatch(result.stderr, /\n\s+at /, result.stderr);
  }
});

test('solve still prints a recommendation for valid arguments', () => {
  const result = run(['tools/solve.mjs', 'tiny', 'success', 'open', 'frequency']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(typeof JSON.parse(result.stdout).word, 'string');
});

test('the server rejects an invalid PORT without a stack trace', () => {
  for (const port of ['abc', '99999', '-1', '12.5', '']) {
    const result = run(['tools/serve.mjs'], { PORT: port });
    assert.equal(result.status, 1, JSON.stringify(port));
    assert.match(result.stderr, /Invalid PORT/);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
  }
});
