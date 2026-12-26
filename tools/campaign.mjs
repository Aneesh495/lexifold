import { randomUUID } from 'node:crypto';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { dirname, join } from 'node:path';
import { mkdir, readFile } from 'node:fs/promises';
import { Model } from '../src/model.mjs';
import { minimax, success } from '../src/search.mjs';
import { benchmarkTree, makeTree, policyReplay, rollup, rootCertificate } from '../src/tree.mjs';
import { atomic, json, local, project, revision, sha, sourceIdentity } from './evidence-io.mjs';
import { campaign, dataset, dataVersion, mainDataset, smallCases } from './workloads.mjs';

try {

const [kind = 'smoke', dest = 'runs/smoke'] = process.argv.slice(2);
if (!['smoke', 'full'].includes(kind)) throw new Error('Choose full or smoke.');
const directory = local(dest);
const start = performance.now();
const expectedRuns = campaign(kind);
const inputHashes = {};
const packs = new Map();
for (const key of new Set(['tiny', ...expectedRuns.map(run => run.datasetId)])) {
  const pack = await dataset(key);
  packs.set(key, pack);
  inputHashes[key] = sha(json(pack));
}
const source = await sourceIdentity();
const manifest = {
  format: 1, kind, dataVersion, runId: randomUUID(), startedAt: new Date().toISOString(),
  source, revision: revision(), inputHashes, seed: null,
  environment: { node: process.version, platform: platform(), release: release(), arch: arch(),
    cpu: cpus()[0]?.model, cores: cpus().length, memory: totalmem() },
  attempted: 0, completed: 0, failed: 0, files: {},
};
await mkdir(dirname(directory), { recursive: true });
try {
  await mkdir(directory);
} catch (error) {
  if (error.code === 'EEXIST') throw new Error('The campaign requires a fresh destination directory.');
  throw error;
}
await atomic(join(directory, 'progress.json'), json({ attempted: 0, completed: 0, expected: expectedRuns.length }));
const write = async (file, value) => {
  const bytes = json(value);
  await atomic(join(directory, file), bytes);
  manifest.files[file] = sha(bytes);
};
const summary = [];
let rootProof = null;
if (kind === 'full') {
  const sample = expectedRuns[0];
  const model = new Model(packs.get(mainDataset), sample.profile);
  const started = performance.now();
  rootProof = rootCertificate(model);
  await write('root.json', rootProof);
  console.log(`Global relaxation scanned ${rootProof.openers} legal openers in ${(performance.now() - started).toFixed(0)}ms`);
}
for (const run of expectedRuns) {
  const started = performance.now();
  manifest.attempted++;
  try {
    const pack = packs.get(run.datasetId);
    const model = new Model(pack, run.profile);
    const { tree, latency, nodes, openingTrials } = benchmarkTree(model, run.policy, run.openers);
    const outcomes = policyReplay(model, tree, run.datasetId);
    const scores = rollup(model, outcomes);
    const wallMs = performance.now() - started;
    const record = { ...run, elapsedMs: wallMs, nodes, scores, tree, outcomes, moveLatencyMs: latency,
      ...(openingTrials ? { openingTrials } : {}) };
    await write(`runs/${run.id}.json`, record);
    summary.push({ ...run, outcome: 'completed', opener: tree.g, elapsedMs: wallMs,
      decisions: latency.length, scores, ...(openingTrials ? { openingTrials: openingTrials.length } : {}) });
    manifest.completed++;
    console.log(`${run.id} ${scores.completed - scores.failIds.length}/${scores.denominator} ${wallMs.toFixed(0)}ms`);
  } catch (error) {
    manifest.failed++;
    const elapsedMs = performance.now() - started;
    await write(`runs/${run.id}.json`, { ...run, outcome: 'failed', error: error.message, elapsedMs });
    summary.push({ ...run, outcome: 'failed', error: error.message, elapsedMs });
    console.error(run.id, error);
  }
  await atomic(join(directory, 'progress.json'), json({ attempted: manifest.attempted,
    completed: manifest.completed, failed: manifest.failed, expected: expectedRuns.length }));
}
const small = [];
for (const profile of smallCases()) {
  const model = new Model(packs.get('tiny'), profile);
  const state = model.initial();
  const worst = minimax(model, state);
  const likely = success(model, state);
  const mmTree = Number.isFinite(worst.value)
    ? makeTree(model, state, position => worst.lookup(position).guesses[0]).tree : null;
  const successTree = makeTree(model, state, position => likely.lookup(position).guesses[0]).tree;
  small.push({ profile, minimax: { worst: Number.isFinite(worst.value) ? worst.value : null,
    openers: worst.guesses.map(guess => model.guesses[guess]), tree: mmTree },
  success: { win: likely.win, cost: likely.cost,
    openers: likely.guesses.map(guess => model.guesses[guess]), tree: successTree } });
}
await write('tiny.json', { packHash: inputHashes.tiny, cases: small });
const bounds = rootProof && ['uniform', 'frequency'].map(prior => {
  const eligible = summary.filter(run => run.datasetId === mainDataset && run.profile.mode === 'open'
    && run.outcome === 'completed' && run.scores.failIds.length === 0);
  eligible.sort((a, b) => a.scores.metrics[prior].cost - b.scores.metrics[prior].cost);
  const winner = eligible[0];
  if (!winner) return { prior, status: 'unverified', reason: 'No all-answer policy is available for this prior.' };
  const metric = winner.scores.metrics[prior];
  const upperWorst = Math.min(...eligible.map(run => run.scores.maxSolved));
  return { prior, status: 'bounded', winningMass: metric.win, totalMass: metric.mass, successGap: 0,
    costUpper: metric.cost, costLower: rootProof[prior].lower, costGap: metric.cost - rootProof[prior].lower,
    upperPolicy: winner.id, worstUpper: upperWorst, worstLower: rootProof.worst.lower };
});
await write('summary.json', { kind, expected: expectedRuns.length, bounds, runs: summary });
manifest.wallMs = performance.now() - start;
manifest.finishedAt = new Date().toISOString();
await atomic(join(directory, 'manifest.json'), json(manifest));
const inputManifest = await readFile(join(project, 'data', 'manifest.json'));
console.log(`Finished ${manifest.completed}/${expectedRuns.length} runs; data manifest ${sha(inputManifest)}`);
if (manifest.failed) process.exitCode = 1;
} catch (error) {
  const reason = error && error.code ? error.code : (error && error.message ? error.message : String(error));
  console.error('' + reason);
  process.exitCode = 1;
}
