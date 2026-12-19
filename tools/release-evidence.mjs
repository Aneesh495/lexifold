import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sha } from './evidence-io.mjs';

const captures = ['studio-desktop.png', 'studio-mobile.png', 'studio-proof.png'];
const check = (condition, message) => {
  if (!condition) throw new Error(message);
};

export async function readReleaseEvidence(dir, head, source) {
  const input = join(dir, 'campaign');
  const bindingBytes = await readFile(join(dir, 'candidate-binding.json'));
  const binding = JSON.parse(bindingBytes);
  check(binding.head === head, 'Evidence does not match the release revision.');
  check(binding.source === source, 'Evidence does not match the release source.');

  async function boundJson(file, expected) {
    const bytes = await readFile(join(dir, file));
    check(sha(bytes) === expected, `Evidence ${file} digest differs.`);
    return JSON.parse(bytes);
  }

  const manifest = await boundJson('campaign/manifest.json', binding.campaignSha256);
  check(manifest.revision === head && manifest.source?.sha256 === source
    && typeof manifest.runId === 'string' && manifest.runId && manifest.runId === binding.runId
    && manifest.completed === 60 && manifest.failed === 0, 'Campaign is not the complete bound release run.');
  for (const file of ['proof.json', 'summary.json']) {
    const proof = await boundJson(file, binding.proofFiles?.[file]);
    check(proof.runId === manifest.runId, `Evidence ${file} run ID differs.`);
  }
  const browser = await boundJson('browser.json', binding.browserSha256);
  check(browser.source === source, 'Browser receipt does not match the release source.');
  check(Array.isArray(browser.checks) && browser.checks.length === 6
    && browser.checks.every(c => c && typeof c.name === 'string' && c.name && c.outcome === 'passed')
    && new Set(browser.checks.map(c => c.name)).size === 6, 'Expected six distinct passing browser journeys.');
  check(Object.keys(browser.screenshots ?? {}).length === 3
    && captures.every(name => Object.hasOwn(browser.screenshots, name)), 'Expected browser captures are missing.');
  for (const name of captures) {
    check(sha(await readFile(join(dir, name))) === browser.screenshots[name]?.sha256,
      `Browser screenshot differs: ${name}`);
  }
  return { input, runId: manifest.runId, bindingSha256: sha(bindingBytes) };
}
