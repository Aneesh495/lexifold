import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile, symlink, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { archiveWithEvidence } from '../tools/release-evidence.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'lexifold-archive-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const committed = join(root, 'committed', 'lexifold');
  const fresh = join(root, 'fresh');
  await mkdir(join(committed, 'evidence', 'campaign'), { recursive: true });
  await mkdir(join(committed, 'evidence', 'browser'), { recursive: true });
  await mkdir(join(fresh, 'campaign'), { recursive: true });
  await writeFile(join(committed, 'source.js'), 'untouched');
  await writeFile(join(committed, 'evidence', 'campaign', 'old.json'), 'stale');
  await writeFile(join(committed, 'evidence', 'proof.json'), 'stale');
  await writeFile(join(committed, 'evidence', 'summary.json'), 'stale');
  await writeFile(join(committed, 'evidence', 'browser.log'), 'historical log');
  await writeFile(join(fresh, 'campaign', 'manifest.json'), JSON.stringify({ files: {} }));
  await writeFile(join(fresh, 'campaign', 'unlisted.txt'), 'must not ship');
  const files = ['proof.json', 'summary.json', 'candidate-binding.json', 'browser.json',
                 'studio-desktop.png', 'studio-mobile.png', 'studio-proof.png'];
  for (const name of files) await writeFile(join(fresh, name), 'fresh ' + name);
  const archive = execFileSync('tar', ['-czf', '-', '-C', join(root, 'committed'), 'lexifold']);
  return { root, fresh, archive, files };
}

test('release archive contains the bound campaign and proof instead of stale tracked evidence', async t => {
  const { root, fresh, archive, files } = await fixture(t);
  const bytes = await archiveWithEvidence(archive, fresh);
  const detached = join(root, 'detached');
  await mkdir(detached);
  execFileSync('tar', ['-xzf', '-', '-C', detached], { input: bytes });
  const source = join(detached, 'lexifold');
  assert.equal(await readFile(join(source, 'source.js'), 'utf8'), 'untouched');
  assert.equal(await readFile(join(source, 'evidence', 'campaign', 'manifest.json'), 'utf8'), JSON.stringify({ files: {} }));
  await assert.rejects(readFile(join(source, 'evidence', 'campaign', 'old.json')), { code: 'ENOENT' });
  await assert.rejects(readFile(join(source, 'evidence', 'campaign', 'unlisted.txt')), { code: 'ENOENT' });
  for (const name of files) {
    const target = ['proof.json', 'summary.json', 'candidate-binding.json'].includes(name)
      ? join(source, 'evidence', name) : join(source, 'evidence', 'browser', name);
    assert.equal(await readFile(target, 'utf8'), 'fresh ' + name);
  }
});

test('refuses symlinks in supplied campaign instead of packaging external files', async t => {
  const { fresh, archive } = await fixture(t);
  await symlink(join(fresh, 'proof.json'), join(fresh, 'campaign', 'alias'));
  await assert.rejects(archiveWithEvidence(archive, fresh), /nonregular evidence/);
});

test('identical evidence bytes reproduce the exact archive across changed timestamps', async t => {
  const { fresh, archive } = await fixture(t);
  const first = await archiveWithEvidence(archive, fresh);
  const time = new Date('2001-01-01T00:00:00Z');
  await utimes(join(fresh, 'proof.json'), time, time);
  // Ensure creation of the second temporary staging tree crosses a tar timestamp tick.
  await new Promise(resolve => setTimeout(resolve, 1100));
  const second = await archiveWithEvidence(archive, fresh);
  assert.deepEqual(second, first);
});
