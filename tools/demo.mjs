import { Model } from '../src/model.mjs';
import { encode } from '../src/feedback.mjs';
import { defaultProfile, tinyPack } from '../src/pack.mjs';
import { describe, inspectRecommendation } from '../src/policy.mjs';
import { success } from '../src/search.mjs';
import { atomic, local } from './evidence-io.mjs';

const input = {
  pack: tinyPack(), profile: { ...defaultProfile, prior: 'frequency' },
  observations: [{ word: 'allee', feedback: [2, 1, 0, 0, 2] }, { word: 'belle', feedback: [0, 0, 0, 2, 2] }],
  probe: 'peels',
};
const model = new Model(input.pack, input.profile);
let state = model.initial();
const turns = [];
for (const { word, feedback } of input.observations) {
  const code = encode(feedback);
  state = model.observe(state, word, code);
  turns.push({ word, feedback, code, candidates: state.candidates.count, posteriorMass: model.mass(state.candidates) });
}
const guess = model.guessIndex(input.probe, state);
let probeWin = 0;
let probeCost = model.mass(state.candidates);
for (const [code, ids] of model.partition(state.candidates, guess)) {
  if (code === model.perfect) probeWin += model.mass(ids);
  else {
    const value = success(model, model.child(state, guess, code, ids));
    probeWin += value.win;
    probeCost += value.cost;
  }
}
const recommendation = inspectRecommendation(model, state, { objective: 'success', budget: 2000, probe: input.probe });
if (!recommendation.bounds.exact) throw new Error('The integrated demonstration must resolve the exact policy.');
const result = { input, turns, probe: { ...describe(model, state, guess), win: probeWin, cost: probeCost },
  exact: recommendation,
  feedbackKey: ['absent', 'elsewhere', 'exact'] };
const text = JSON.stringify(result, null, 2) + '\n';
try {
  await atomic(local(process.argv[2] ?? 'runs/demo.json'), text);
} catch (error) {
  const reason = error && error.code ? error.code : (error && error.message ? error.message : String(error));
  console.error('Could not write demo output: ' + reason);
  process.exit(1);
}
process.stdout.write(text);
