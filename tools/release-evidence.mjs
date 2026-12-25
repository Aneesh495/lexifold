import { cp, lstat, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { join, relative } from 'node:path';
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

// Called only after readReleaseEvidence, export-proof --check and verify pass.
// Keep the committed source intact, but replace its historical campaign and
// browser evidence with the exact accepted artifacts in the release directory.
export async function archiveWithEvidence(committedArchive, dir) {
  const regular = async path => {
    const info = await lstat(path);
    check(info.isFile() || info.isDirectory(), 'Cannot package nonregular evidence.');
    return true;
  };
  const campaign = join(dir, 'campaign');
  const manifest = JSON.parse(await readFile(join(campaign, 'manifest.json'), 'utf8'));
  const expected = new Set(['manifest.json', ...Object.keys(manifest.files ?? {})]);
  const campaignFilter = async path => {
    await regular(path);
    const name = relative(campaign, path).split('\\').join('/');
    const info = await lstat(path);
    if (info.isDirectory()) return name === '' || [...expected].some(file => file.startsWith(name + '/'));
    return expected.has(name);
  };
  const stage = await mkdtemp(join(tmpdir(), 'lexifold-package-'));
  const root = join(stage, 'lexifold', 'evidence');
  try {
    execFileSync('tar', ['-xzf', '-', '-C', stage], { input: committedArchive });
    for (const name of ['campaign', 'browser']) {
      await rm(join(root, name), { recursive: true, force: true });
    }
    await mkdir(join(root, 'browser'), { recursive: true });
    await cp(campaign, join(root, 'campaign'), { recursive: true, filter: campaignFilter });
    for (const name of ['proof.json', 'summary.json', 'candidate-binding.json']) {
      await regular(join(dir, name));
      await cp(join(dir, name), join(root, name));
    }
    for (const name of ['browser.json', ...captures]) {
      await regular(join(dir, name));
      await cp(join(dir, name), join(root, 'browser', name));
    }
    // The Linux release runner uses GNU tar. Normalize metadata and ordering
    // before compression so fresh staging directories do not alter the asset.
    const tar = execFileSync('tar', ['--format=ustar', '--sort=name', '--mtime=@0',
      '--owner=0', '--group=0', '--numeric-owner', '-cf', '-', '-C', stage, 'lexifold'],
      { maxBuffer: 32 * 1024 * 1024 });
    return gzipSync(tar, { level: 9 });
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}
