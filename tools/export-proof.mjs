import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { atomic, json, local, readJson } from './evidence-io.mjs';
import { dataset } from './workloads.mjs';

async function main() {

const [source = 'evidence/campaign', output = 'evidence'] = process.argv.slice(2).map(local);
const tiny = await readJson(join(source, 'tiny.json'));
const summary = await readJson(join(source, 'summary.json'));
const manifest = await readJson(join(source, 'manifest.json'));
const entries = [];
const pack = await dataset('tiny');
for (const record of [...tiny.cases].reverse()) {
  const { profile } = record;
  const key = `Sampler · ${profile.mode} · ${profile.prior} · ${profile.horizon} turns`;
  const mass = profile.prior === 'uniform' ? pack.answers.length
    : pack.answers.reduce((sum, [, weight]) => sum + weight, 0);
  entries.push({ title: `${key} · Success`, length: profile.length,
    detail: `Exact: winning mass ${record.success.win}/${mass}. Charged cost ${record.success.cost}/${mass}. ${record.success.openers.length} tied openers.`,
    tree: record.success.tree });
  entries.push({ title: `${key} · Minimax`, length: profile.length,
    detail: record.minimax.tree ? `Exact: worst case ${record.minimax.worst} turns. ${record.minimax.openers.length} tied openers.`
      : 'Exhaustive enumeration found no policy that wins every branch in budget.',
    tree: record.minimax.tree });
}
const representatives = summary.runs.filter(run => run.outcome === 'completed' && run.profile.prior === 'uniform'
  && (run.profile.mode === 'open' ? run.policy === 'guarded' : run.policy === 'feasible'));
for (const run of representatives) {
  const record = await readJson(join(source, 'runs', `${run.id}.json`));
  entries.push({ title: `${run.datasetId} · ${run.profile.mode} · ${run.policy === 'feasible' ? 'Feasibility search' : 'Horizon guard'}`, length: run.profile.length,
    detail: `Verified replay: ${record.scores.denominator - record.scores.failIds.length}/${record.scores.denominator} solved.`,
    tree: record.tree });
}
const views = {
  'proof.json': json({ version: 1, runId: manifest.runId, entries }),
  'summary.json': json({ ...summary, runId: manifest.runId, source: manifest.source.sha256 }),
};
for (const [name, bytes] of Object.entries(views)) {
  const path = join(output, name);
  if (process.argv[4] === '--check') {
    if (await readFile(path, 'utf8') !== bytes) throw new Error(`Public evidence differs: ${name}`);
  } else await atomic(path, bytes);
}
}

main().catch((error) => {
  const reason = error && error.code ? error.code : (error && error.message ? error.message : String(error));
  console.error('Could not export proof: ' + reason);
  process.exitCode = 1;
});
