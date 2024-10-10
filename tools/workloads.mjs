import { readFile } from 'node:fs/promises';
import { defaultProfile, tinyPack, validatePack } from '../src/pack.mjs';

export const mainDataset = 'main-us5';
export const dataVersion = 1;
const policyNames = ['frequency', 'entropy', 'greedy', 'worst', 'rollout', 'posterior', 'guarded'];
const feasibilityOpeners = 'aloes arose lares raise rales rates riels riles serai slier stare tales tares taser tears tires torse tries'.split(' ');

async function builtin(locale) {
  return validatePack(JSON.parse(await readFile(new URL(`../data/${locale}-5.json`, import.meta.url))));
}

export async function dataset(id) {
  if (id === 'tiny') return tinyPack();
  if (id === mainDataset) return builtin('en-US');
  if (id === 'rare-uk5') {
    const pack = await builtin('en-GB');
    return { ...pack, name: 'UK rare-answer stress', answers: pack.answers.filter(([, weight]) => weight <= 291) };
  }
  throw new Error(`Unknown workload dataset ${id}`);
}

export function campaign(kind) {
  const modes = ['open', 'hints', 'consistent'];
  const priors = ['uniform', 'frequency'];
  const runs = [];
  for (const datasetId of kind === 'full' ? [mainDataset, 'rare-uk5'] : ['tiny']) {
    for (const mode of datasetId === 'rare-uk5' ? ['open'] : modes) {
      for (const prior of priors) {
        const constraintTrial = kind === 'full' && datasetId === mainDataset && mode !== 'open';
        for (const policy of constraintTrial ? [...policyNames, 'feasible'] : policyNames) {
          if (kind === 'smoke' && policy !== 'posterior') continue;
          const id = [datasetId, mode, prior, policy].join('.');
          const locale = datasetId === 'rare-uk5' ? 'en-GB' : 'en-US';
          runs.push({ id, datasetId, policy, profile: { ...defaultProfile, locale, mode, prior },
            ...(policy === 'feasible' ? { openers: feasibilityOpeners } : {}) });
        }
      }
    }
  }
  return runs;
}

export function smallCases() {
  return ['open', 'hints', 'consistent'].flatMap(mode => ['uniform', 'frequency']
    .flatMap(prior => [2, 3, 6].map(horizon => ({ ...defaultProfile, mode, prior, horizon }))));
}
