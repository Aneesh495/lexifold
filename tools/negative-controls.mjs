import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { atomic, json, local, project, readJson, sha } from './evidence-io.mjs';

try {

const source = local(process.argv[2] ?? 'runs/smoke');
const parent = join(project, 'runs');
await atomic(join(parent, '.keep'), '');
const dir = await mkdtemp(join(parent, 'negative-'));
const full = (await readJson(join(source, 'manifest.json'))).kind === 'full';
const runFile = full ? 'runs/main-us5.open.uniform.frequency.json' : 'runs/tiny.open.uniform.posterior.json';
const controls = [
  { name: 'forged exact score', file: 'tiny.json', expected: 'claimed tiny charged cost differs',
    patch: data => { data.cases[0].success.cost += 1; } },
  { name: 'legal-shaped bogus edge', file: runFile, expected: 'tree partition feedback differs',
    patch: data => { data.tree.b[0][0] = -1 + 3 ** 5 - 1; } },
  { name: full ? 'omitted real failure' : 'forged failure rollup entry', file: runFile,
    expected: 'failure IDs, distribution or objective rollup differs',
    patch: data => {
      if (full && !data.scores.failIds.pop()) throw new Error('Control needs a real failed answer.');
      if (!full) data.scores.failIds.push(data.outcomes[0].id);
    } },
  { name: 'substituted replay', file: runFile, expected: 'deterministic replay differs',
    patch: data => { data.outcomes[0].turns += 1; } },
  { name: 'wrong action under replay', file: runFile, expected: 'illegal tree action',
    patch: data => { data.tree.g = 'zzzzz'; } },
  ...(full ? [{ name: 'forged optimizer comparison', file: 'runs/main-us5.hints.uniform.feasible.json',
    expected: 'opening trial result differs',
    patch: data => { data.openingTrials[0].cost += 1; } }] : []),
  { name: 'input mismatch', expected: 'frozen input identity differs',
    patch: data => { data.inputHashes.tiny = '0'.repeat(64); } },
  { name: 'missing evidence entry', expected: 'manifest entries differ',
    patch: data => { delete data.files['tiny.json']; } },
  { name: 'corruption', expected: 'file checksum differs',
    raw: true, patch: async target => writeFile(join(target, 'tiny.json'), '{"damaged":') },
];
const observed = [];
try {
  for (const [index, control] of controls.entries()) {
    const target = join(dir, String(index));
    await cp(source, target, { recursive: true });
    const manifestPath = join(target, 'manifest.json');
    const manifest = await readJson(manifestPath);
    if (control.raw) await control.patch(target);
    else if (control.file) {
      const file = join(target, control.file);
      const record = await readJson(file);
      control.patch(record);
      const bytes = json(record);
      await atomic(file, bytes);
      manifest.files[control.file] = sha(bytes);
    } else control.patch(manifest);
    await atomic(manifestPath, json(manifest));
    const result = spawnSync(process.execPath, ['tools/verify.mjs', target], { cwd: project, encoding: 'utf8' });
    const transcript = result.stdout + result.stderr;
    if (result.status !== 1 || !transcript.includes(control.expected)) {
      throw new Error(`Control ${control.name} got exit ${result.status}: ${transcript}`);
    }
    observed.push({ control: control.name, hashesRecomputed: Boolean(control.file), code: result.status,
      output: transcript.trim(), expected: control.expected });
    console.log(`Rejected ${control.name}: ${control.expected}`);
    await rm(target, { recursive: true, force: true });
  }
  if (process.argv[3]) await atomic(local(process.argv[3]), json({ sourceRun: (await readJson(join(source, 'manifest.json'))).runId,
    observed }));
} finally {
  await rm(dir, { recursive: true, force: true });
}
} catch (error) {
  const reason = error && error.code ? error.code : (error && error.message ? error.message : String(error));
  console.error(reason);
  process.exitCode = 1;
}
