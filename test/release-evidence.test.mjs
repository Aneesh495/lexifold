import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { json, sha } from '../tools/evidence-io.mjs';
import { readReleaseEvidence } from '../tools/release-evidence.mjs';

const head = 'a'.repeat(40), source = 'b'.repeat(64), runId = 'fresh-run';
const names = ['studio-desktop.png', 'studio-mobile.png', 'studio-proof.png'];
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'lexifold-release-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'campaign'));
  const manifest = json({ revision: head, source: { sha256: source }, runId, completed: 60, failed: 0 });
  const proof = json({ runId });
  const summary = json({ runId, source });
  const browser = json({ source, checks: Array.from({ length: 6 }, (_, i) => ({ name: `check-${i}`, outcome: 'passed' })),
    screenshots: Object.fromEntries(names.map(name => [name, { sha256: sha(name) }])) });
  const binding = { head, source, runId, campaignSha256: sha(manifest), browserSha256: sha(browser),
    proofFiles: { 'proof.json': sha(proof), 'summary.json': sha(summary) } };
  await Promise.all(Object.entries({ 'campaign/manifest.json': manifest, 'proof.json': proof,
    'summary.json': summary, 'browser.json': browser, 'candidate-binding.json': json(binding),
    ...Object.fromEntries(names.map(name => [name, name])) }).map(([name, bytes]) => writeFile(join(dir, name), bytes)));
  return { dir, binding, browser };
}
test('fresh browser and proof files travel with their exact campaign', async t => {
  const { dir } = await fixture(t);
  const release = await readReleaseEvidence(dir, head, source);
  assert.equal(release.input, join(dir, 'campaign'));
  assert.equal(release.runId, runId);
  assert.match(release.bindingSha256, /^[a-f\d]{64}$/);
});
test('refuses a receipt for a different revision or source', async t => {
  const { dir } = await fixture(t);
  await assert.rejects(readReleaseEvidence(dir, 'c'.repeat(40), source), /release revision/);
  await assert.rejects(readReleaseEvidence(dir, head, 'd'.repeat(64)), /release source/);
});
test('refuses tampered proof and screenshot contents', async t => {
  const { dir } = await fixture(t);
  await writeFile(join(dir, 'proof.json'), json({ runId, changed: true }));
  await assert.rejects(readReleaseEvidence(dir, head, source), /proof.json digest/);
  await writeFile(join(dir, 'proof.json'), json({ runId }));
  await writeFile(join(dir, names[0]), 'different capture');
  await assert.rejects(readReleaseEvidence(dir, head, source), /screenshot differs/);
});
test('refuses missing or duplicated journeys and noncanonical capture names', async t => {
  const { dir, binding, browser } = await fixture(t);
  const receipt = JSON.parse(browser);
  receipt.checks[1] = receipt.checks[0];
  let changed = json(receipt);
  await writeFile(join(dir, 'browser.json'), changed);
  await writeFile(join(dir, 'candidate-binding.json'), json({ ...binding, browserSha256: sha(changed) }));
  await assert.rejects(readReleaseEvidence(dir, head, source), /six distinct passing/);
  receipt.checks[1] = { name: 'game-again', outcome: 'passed' };
  receipt.screenshots['extra.png'] = receipt.screenshots[names[0]];
  delete receipt.screenshots[names[0]];
  changed = json(receipt);
  await writeFile(join(dir, 'browser.json'), changed);
  await writeFile(join(dir, 'candidate-binding.json'), json({ ...binding, browserSha256: sha(changed) }));
  await assert.rejects(readReleaseEvidence(dir, head, source), /expected browser captures/i);
});
