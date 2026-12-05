import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { json, local, project, readJson, sha, sourceIdentity } from './evidence-io.mjs';
import { independentRollup, independentRoot, independentTiny, independentTree } from './oracle.mjs';
import { campaign, dataset, dataVersion, mainDataset, smallCases } from './workloads.mjs';

function expect(condition, description) {
  if (!condition) throw new Error(description);
}

function same(left, right, description) {
  expect(isDeepStrictEqual(left, right), description);
}

function compareTiming(run) {
  expect(Number.isFinite(run.elapsedMs) && run.elapsedMs >= 0 && Array.isArray(run.moveLatencyMs)
    && run.moveLatencyMs.length > 0 && run.moveLatencyMs.every(value => Number.isFinite(value) && value >= 0),
  'invalid timing record');
  expect(run.moveLatencyMs.reduce((sum, value) => sum + value, 0) <= run.elapsedMs, 'impossible latency aggregate');
}

function checkCoverage(tree) {
  if (typeof tree === 'string') return { decisions: 0, nodes: 1 };
  return tree.b.reduce((sum, [, branch]) => {
    const child = checkCoverage(branch);
    return { decisions: sum.decisions + child.decisions, nodes: sum.nodes + child.nodes };
  }, { decisions: 1, nodes: 1 });
}

function checkTrials(run, pack, selectedScores) {
  if (!run.openers) {
    expect(run.openingTrials === undefined, 'undeclared opening trials');
    return 0;
  }
  expect(Array.isArray(run.openingTrials), 'missing opening trials');
  same(run.openingTrials.map(trial => trial.word), run.openers, 'opening trial coverage differs');
  for (const trial of run.openingTrials) {
    const selected = trial.word === run.tree.g;
    expect(Number.isFinite(trial.elapsedMs) && trial.elapsedMs >= 0, 'invalid opening trial elapsed time');
    expect(selected ? trial.tree === null : trial.tree?.g === trial.word, 'opening trial tree root differs');
    const scores = selected ? selectedScores : independentRollup(pack, run.profile,
      independentTree(pack, run.profile, trial.tree, run.datasetId));
    const metrics = scores.metrics[run.profile.prior];
    same([trial.failures, trial.win, trial.cost], [scores.failIds.length, metrics.win, metrics.cost],
      'opening trial result differs');
  }
  const ranks = run.openingTrials.toSorted((left, right) => left.failures - right.failures
    || right.win - left.win || left.cost - right.cost
    || left.word.localeCompare(right.word, 'en-US'));
  expect(ranks[0].word === run.tree.g, 'the selected tree loses the frozen opener comparison');
  return ranks.length;
}

async function main(directory) {
  const manifest = await readJson(join(directory, 'manifest.json'));
  expect(manifest.format === 1 && manifest.dataVersion === dataVersion && ['smoke', 'full'].includes(manifest.kind),
    'unsupported evidence manifest');
  same(manifest.source, await sourceIdentity(), 'source identity differs');
  const corpus = await readJson(join(project, 'data', 'manifest.json'));
  for (const [name, entry] of Object.entries(corpus.profiles)) {
    expect(sha(await readFile(join(project, 'data', name))) === entry.sha256, `corpus bytes differ: ${name}`);
  }
  const planned = campaign(manifest.kind);
  const names = ['summary.json', 'tiny.json', ...planned.map(run => `runs/${run.id}.json`)];
  if (manifest.kind === 'full') names.push('root.json');
  same(Object.keys(manifest.files).sort(), names.sort(), 'manifest entries differ from frozen workload');
  expect(typeof manifest.runId === 'string' && typeof manifest.startedAt === 'string'
    && manifest.wallMs >= 0 && manifest.environment?.node, 'missing run provenance');
  const packs = {};
  for (const id of new Set(['tiny', ...planned.map(run => run.datasetId)])) packs[id] = await dataset(id);
  same(manifest.inputHashes, Object.fromEntries(Object.entries(packs).map(([key, pack]) => [key, sha(json(pack))])),
    'frozen input identity differs');
  const load = async name => {
    const bytes = await readFile(join(directory, name));
    expect(sha(bytes) === manifest.files[name], `file checksum differs: ${name}`);
    return JSON.parse(bytes);
  };
  const summary = await load('summary.json');
  expect(summary.kind === manifest.kind && summary.runs.length === planned.length
    && summary.expected === planned.length, 'workload denominator differs');
  let completed = 0;
  let trialTrees = 0;
  const checked = [];
  for (const [index, descriptor] of planned.entries()) {
    const run = await load(`runs/${descriptor.id}.json`);
    for (const field of Object.keys(descriptor)) same(run[field], descriptor[field], 'profile or policy differs');
    if (run.outcome === 'failed') {
      expect(typeof run.error === 'string' && Number.isFinite(run.elapsedMs), 'missing run failure detail');
      same(summary.runs[index], run, 'failure rollup differs');
      continue;
    }
    const pack = packs[run.datasetId];
    const outcomes = independentTree(pack, run.profile, run.tree, run.datasetId);
    same(run.outcomes, outcomes, 'deterministic replay differs from recorded outcomes');
    const scores = independentRollup(pack, run.profile, outcomes);
    same(run.scores, scores, 'failure IDs, distribution or objective rollup differs');
    compareTiming(run);
    const coverage = checkCoverage(run.tree);
    expect(coverage.decisions === run.moveLatencyMs.length && coverage.nodes === run.nodes,
      'timing denominator differs from visited tree');
    const openingTrials = checkTrials(run, pack, scores);
    trialTrees += openingTrials ? openingTrials - 1 : 0;
    same(summary.runs[index], { ...descriptor, outcome: 'completed', opener: run.tree.g,
      elapsedMs: run.elapsedMs, decisions: coverage.decisions, scores,
      ...(openingTrials ? { openingTrials } : {}) }, 'summary differs from verified run');
    checked.push(summary.runs[index]);
    completed++;
  }
  expect(manifest.attempted === planned.length && manifest.completed === completed
    && manifest.failed === planned.length - completed, 'attempted or completed counters differ');
  const tiny = await load('tiny.json');
  const cases = smallCases();
  expect(tiny.packHash === manifest.inputHashes.tiny && tiny.cases.length === cases.length, 'small proof coverage differs');
  let oracleActions = 0;
  for (const [index, profile] of cases.entries()) {
    const record = tiny.cases[index];
    same(record.profile, profile, 'tiny proof profile differs');
    const optimum = independentTiny(packs.tiny, profile);
    oracleActions += optimum.actions;
    same(record.minimax.worst, optimum.worst, 'claimed tiny minimax value differs');
    same(record.minimax.openers, optimum.minimax, 'claimed tiny minimax openers differ');
    same(record.success.win, optimum.win, 'claimed tiny success mass differs');
    same(record.success.cost, optimum.cost, 'claimed tiny charged cost differs');
    same(record.success.openers, optimum.success, 'claimed tiny success openers differ');
    const success = independentRollup(packs.tiny, profile,
      independentTree(packs.tiny, profile, record.success.tree, 'tiny')).metrics[profile.prior];
    expect(success.win === optimum.win && success.cost === optimum.cost, 'small success tree misses objective');
    if (optimum.worst === null) expect(record.minimax.tree === null, 'infeasible minimax has a tree');
    else {
      const worst = independentRollup(packs.tiny, profile,
        independentTree(packs.tiny, profile, record.minimax.tree, 'tiny'));
      expect(worst.maxSolved === optimum.worst && !worst.failIds.length, 'small minimax tree misses objective');
    }
  }
  if (manifest.kind === 'full') {
    const root = await load('root.json');
    console.log(`Replay verified ${completed} policy runs and ${cases.length} tiny proofs; checking every possible opener bound`);
    const independent = independentRoot(packs[mainDataset], planned[0].profile);
    same(root, independent, 'global bound or scope differs');
    expect(packs[mainDataset].answers.length >= 2000, 'main corpus is below declared minimum');
    expect(checked.some(run => run.datasetId === mainDataset && !run.scores.failIds.length),
      'no six-guess zero-failure policy');
    expect(Array.isArray(summary.bounds) && summary.bounds.length === 2, 'bounds missing');
    for (const [index, prior] of ['uniform', 'frequency'].entries()) {
      const claim = summary.bounds[index];
      const candidates = checked.filter(run => run.datasetId === mainDataset
        && run.profile.mode === 'open' && !run.scores.failIds.length);
      candidates.sort((a, b) => a.scores.metrics[prior].cost - b.scores.metrics[prior].cost);
      if (!candidates.length) {
        expect(claim.prior === prior && claim.status === 'unverified', 'missing honest bound status');
        continue;
      }
      const winner = candidates[0];
      const metric = winner.scores.metrics[prior];
      same(claim, { prior, status: 'bounded', winningMass: metric.win, totalMass: metric.mass,
        successGap: 0, costUpper: metric.cost, costLower: independent[prior].lower,
        costGap: metric.cost - independent[prior].lower, upperPolicy: winner.id,
        worstUpper: Math.min(...candidates.map(run => run.scores.maxSolved)), worstLower: independent.worst.lower },
      'claimed bound gap differs from global relaxation and verified policy');
    }
  } else expect(summary.bounds === null, 'smoke evidence claims a global bound');
  console.log(`Verified ${completed}/${planned.length} policy runs, ${trialTrees} additional opener trees, ${cases.length} exhaustive tiny cases, ${oracleActions} oracle actions`);
  expect(completed === planned.length, 'campaign contains failed workloads');
}

try {
  await main(local(process.argv[2] ?? 'evidence/campaign'));
} catch (error) {
  console.error(`Verification rejected: ${error.message}`);
  process.exitCode = 1;
}
