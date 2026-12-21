import { Model } from '../src/model.mjs';
import { defaultProfile } from '../src/pack.mjs';
import { inspectRecommendation } from '../src/policy.mjs';
import { dataset } from './workloads.mjs';
import { readJson } from './evidence-io.mjs';


try {
  if (process.argv.length > 7) {
    throw new Error('Usage: solve [pack] [minimax|success] [mode] [prior] [history.json]');
  }
  const [input, objective = 'success', mode = 'open', prior = 'uniform', historyFile] = process.argv.slice(2);
  if (!['minimax', 'success'].includes(objective)) throw new Error('Expected objective: minimax or success.');
  const pack = input?.endsWith('.json') ? await readJson(input) : await dataset(input ?? 'tiny');
  const model = new Model(pack, { ...defaultProfile, locale: pack.locale, length: pack.length, mode, prior });
  const state = model.replay(historyFile ? await readJson(historyFile) : []);
  if (state.solved || !state.remaining) console.log(JSON.stringify({ terminal: true, solved: state.solved }));
  else {
    const result = inspectRecommendation(model, state, { objective, budget: 1500 });
    console.log(JSON.stringify({ profile: model.profile, candidates: state.candidates.count, ...result }, null, 2));
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
