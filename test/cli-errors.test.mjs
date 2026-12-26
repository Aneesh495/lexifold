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

test('inspect-tree accepts only actual decimal feedback codes', () => {
  const args = ['tools/inspect-tree.mjs', 'evidence/campaign', 'tiny'];
  const root = run(args);
  assert.equal(root.status, 0, root.stderr);
  const [code] = JSON.parse(root.stdout).feedbackCodes;
  const valid = run([...args, String(code)]);
  assert.equal(valid.status, 0, valid.stderr);
  assert.equal(JSON.parse(valid.stdout).pattern, String(code));
  for (const token of ['0x' + code.toString(16), code + 'e0', '+' + code]) {
    const invalid = run([...args, token]);
    assert.equal(invalid.status, 1, token);
    assert.match(invalid.stderr, /Invalid feedback code/);
    assert.equal(invalid.stdout, '');
  }
});

test('solve and inspect-tree reject extra arguments instead of ignoring them', () => {
  for (const args of [
    ['tools/solve.mjs', 'tiny', 'success', 'open', 'uniform', '', 'unexpected'],
    ['tools/inspect-tree.mjs', 'evidence/campaign', 'tiny', '', 'unexpected'],
  ]) {
    const result = run(args);
    assert.equal(result.status, 1, args[0]);
    assert.equal(result.stdout, '', args[0]);
    assert.match(result.stderr, /Usage:/);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
  }
});

test('demo reports an unwritable output path without a stack trace', () => {
  for (const output of ['/no/such/dir/out.json', '/tmp']) {
    const result = run(['tools/demo.mjs', output]);
    assert.equal(result.status, 1, output);
    assert.match(result.stderr, /Could not write demo output:/);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
  }
});

test('export-proof reports a missing evidence directory without a stack trace', () => {
  const result = run(['tools/export-proof.mjs', '/no/such/dir/out']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Could not export proof: ENOENT/);
  assert.doesNotMatch(result.stderr, /\n\s+at /);
});

test('campaign rejects an unknown kind on one line', () => {
  const result = run(['tools/campaign.mjs', '/no/such']);
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim(), 'Choose full or smoke.');
  assert.doesNotMatch(result.stderr, /\n\s+at /);
});

test('negative controls report a missing evidence directory on one line', () => {
  const result = run(['tools/negative-controls.mjs', '/no/such']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /ENOENT/);
  assert.doesNotMatch(result.stderr, /\n\s+at /);
});

test('release reports a missing evidence directory on one line', () => {
  const result = run(['tools/release.mjs', '/no/such/dir/out']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^Could not build release:/);
  assert.doesNotMatch(result.stderr, /\n\s+at /);
});
