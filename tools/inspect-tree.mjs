import { join } from 'node:path';
import { readJson } from './evidence-io.mjs';

const [directory = 'evidence/campaign', selector = 'tiny', pattern = ''] = process.argv.slice(2);
const summary = await readJson(join(directory, 'summary.json'));
let record;
let tree;
if (selector === 'tiny') {
  const data = await readJson(join(directory, 'tiny.json'));
  record = data.cases.find(item =>
    item.profile.mode === 'open' && item.profile.prior === 'frequency' && item.profile.horizon === 6);
  tree = record.success.tree;
} else {
  if (!summary.runs.some(run => run.id === selector)) throw new Error('Choose an ID from summary.json.');
  record = await readJson(join(directory, 'runs', `${selector}.json`));
  tree = record.tree;
}
for (const part of pattern ? pattern.split(',') : []) {
  if (!/^[0-9]+$/.test(part) || !Number.isSafeInteger(Number(part))) {
    throw new Error(`Invalid feedback code ${JSON.stringify(part)}: use a decimal integer.`);
  }
  if (!tree?.b) throw new Error('This path already ended.');
  tree = tree.b.find(([code]) => code === Number(part))?.[1];
  if (!tree) throw new Error('The feedback is unreachable on the selected path.');
}
console.log(JSON.stringify({ selector, pattern, profile: record.profile, action: tree?.g, terminal: typeof tree === 'string' ? tree : null,
  feedbackCodes: tree?.b?.map(([code]) => code) ?? [], scores: record.scores ?? null }, null, 2));
