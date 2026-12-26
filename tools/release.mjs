import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { archiveWithEvidence, readReleaseEvidence } from './release-evidence.mjs';
import { atomic, json, local, project, readJson, revision, sha, sourceIdentity } from './evidence-io.mjs';

try {

const args = process.argv.slice(2);
const external = args[0] === '--evidence';
if ((external && args.length !== 2) || (!external && (args.length > 1 || args[0]?.startsWith('--')))) {
  throw new Error('Usage: node tools/release.mjs [campaign-dir | --evidence extracted-actions-artifact]');
}
const evidenceDir = external ? local(args[1]) : join(project, 'evidence');
const output = local(process.env.RELEASE_DIR ?? 'runs/release');
const candidate = revision();
if (!candidate || execFileSync('git', ['status', '--porcelain'], { cwd: project, encoding: 'utf8' }).trim()) {
  throw new Error('Release requires a clean Git checkout.');
}
const { version } = await readJson(join(project, 'package.json'));
const source = await sourceIdentity();
const externalRun = external ? await readReleaseEvidence(evidenceDir, candidate, source.sha256) : null;
const input = externalRun?.input ?? local(args[0] ?? 'evidence/campaign');
const { runId } = await readJson(join(input, 'manifest.json'));
if (!externalRun) {
  const proof = await readJson(join(evidenceDir, 'proof.json'));
  const browser = await readJson(join(evidenceDir, 'browser', 'browser.json'));
  if (proof.runId !== runId || browser.source !== source.sha256 || browser.checks.length !== 6
      || Object.keys(browser.screenshots).length !== 3 || !browser.checks.every(check => check.outcome === 'passed')) {
    throw new Error('Browser and proof evidence must match this release source and run.');
  }
  for (const [name, screenshot] of Object.entries(browser.screenshots)) {
    const actual = await readFile(join(evidenceDir, 'browser', name));
    if (screenshot.sha256 !== sha(actual)) throw new Error(`Browser screenshot differs: ${name}`);
  }
}
execFileSync(process.execPath, ['tools/export-proof.mjs', input, evidenceDir, '--check'],
  { cwd: project, stdio: 'inherit' });
execFileSync(process.execPath, ['tools/verify.mjs', input], { cwd: project, stdio: 'inherit' });
execFileSync(process.execPath, ['tools/check-docs.mjs'], { cwd: project, stdio: 'inherit' });
await mkdir(output, { recursive: true });
const name = `lexifold-v${version}.tar.gz`;
const committedArchive = execFileSync('git', ['archive', '--format=tar.gz', '--prefix=lexifold/', candidate],
  { cwd: project, maxBuffer: 32 * 1024 * 1024 });
const bytes = externalRun ? await archiveWithEvidence(committedArchive, evidenceDir) : committedArchive;
await atomic(join(output, name), bytes);
await atomic(join(output, `lexifold-v${version}-release.json`), json({
  version, revision: candidate, source: source.sha256, runId,
  archive: name, sha256: sha(bytes), bytes: bytes.length,
  ...(externalRun ? { evidenceBindingSha256: externalRun.bindingSha256 } : {}),
}));
console.log(`Packaged ${name}: ${sha(bytes)}`);
} catch (error) {
  const reason = error && error.code ? error.code : (error && error.message ? error.message : String(error));
  console.error('Could not build release: ' + reason);
  process.exitCode = 1;
}
