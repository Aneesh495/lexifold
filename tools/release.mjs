import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { atomic, json, local, project, readJson, revision, sha, sourceIdentity } from './evidence-io.mjs';

const input = local(process.argv[2] ?? 'evidence/campaign');
const output = local(process.env.RELEASE_DIR ?? 'runs/release');
const candidate = revision();
if (!candidate || execFileSync('git', ['status', '--porcelain'], { cwd: project, encoding: 'utf8' }).trim()) {
  throw new Error('Release requires a clean Git checkout.');
}
const { version } = await readJson(join(project, 'package.json'));
const { runId } = await readJson(join(input, 'manifest.json'));
const proof = await readJson(join(project, 'evidence', 'proof.json'));
const browser = await readJson(join(project, 'evidence', 'browser', 'browser.json'));
const source = await sourceIdentity();
if (proof.runId !== runId || browser.source !== source.sha256 || browser.checks.length !== 6
    || Object.keys(browser.screenshots).length !== 3 || !browser.checks.every(check => check.outcome === 'passed')) {
  throw new Error('Browser and proof evidence must match this release source and run.');
}
for (const [name, screenshot] of Object.entries(browser.screenshots)) {
  const actual = await readFile(join(project, 'evidence', 'browser', name));
  if (screenshot.sha256 !== sha(actual)) throw new Error(`Browser screenshot differs: ${name}`);
}
execFileSync(process.execPath, ['tools/export-proof.mjs', input, 'evidence', '--check'],
  { cwd: project, stdio: 'inherit' });
execFileSync(process.execPath, ['tools/verify.mjs', input], { cwd: project, stdio: 'inherit' });
execFileSync(process.execPath, ['tools/check-docs.mjs'], { cwd: project, stdio: 'inherit' });
await mkdir(output, { recursive: true });
const name = `lexifold-v${version}.tar.gz`;
const bytes = execFileSync('git', ['archive', '--format=tar.gz', '--prefix=lexifold/', candidate],
  { cwd: project, maxBuffer: 32 * 1024 * 1024 });
await atomic(join(output, name), bytes);
await atomic(join(output, `lexifold-v${version}-release.json`), json({
  version, revision: candidate, source: source.sha256, runId,
  archive: name, sha256: sha(bytes), bytes: bytes.length,
}));
console.log(`Packaged ${name}: ${sha(bytes)}`);
