import test from 'node:test';
import assert from 'node:assert/strict';
import { topMass } from '../src/search.mjs';

function literalMass(model, ids, keep) {
  if (keep >= ids.length) return model.mass(ids);
  return [...ids].sort((a, b) => model.weights[b] - model.weights[a])
    .slice(0, keep).reduce((sum, id) => sum + model.weights[id], 0);
}

function makeWeights(n, seed) {
  let x = seed;
  const weights = Array.from({length: n}, () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return 1 + (x % 100000000);
  });
  const model = {weights, mass(ids) { return ids.reduce((sum, id) => sum + weights[id], 0); }};
  const ids = Array.from({length: n}, (_, id) => id);
  return {model, ids};
}

test('bounded optimistic feedback mass equals previous literal sort across capacities', () => {
  let checked = 0;
  for (let seed = 1; seed <= 48; seed++) {
    for (const n of [1, 7, 63, 64, 127, 256, 997]) {
      const {model, ids} = makeWeights(n, seed);
      if (seed % 3 === 0) model.weights.fill(seed);
      for (const k of new Set([0, 1, 2, 5, Math.floor(n / 4), Math.floor(n / 2), n, n + 1])) {
        assert.equal(topMass(model, ids, k), literalMass(model, ids, k));
        checked++;
      }
    }
  }
  console.log('optimistic mass exact controls:', checked);
});

test('paired sparse and dense optimistic mass benchmark', () => {
  const {model, ids} = makeWeights(12000, 12345);
  const median = xs => [...xs].sort((a,b)=>a-b)[Math.floor(xs.length / 2)];
  const time = (fn, k) => {
    const begin = performance.now();
    let value;
    for (let repeat = 0; repeat < 8; repeat++) value = fn(model, ids, k);
    return [performance.now() - begin, value];
  };
  for (const k of [1, 32, 6000]) {
    const expected = literalMass(model, ids, k);
    time(literalMass,k); time(topMass,k);
    const before = [], after = [];
    for (let trial = 0; trial < 6; trial++) {
      const methods = trial % 2 ? [[topMass,after],[literalMass,before]] : [[literalMass,before],[topMass,after]];
      for (const [fn, times] of methods) {
        const [ms, value] = time(fn,k);
        assert.equal(value, expected);
        times.push(ms);
      }
    }
    console.log(`optimistic mass n=12000 k=${k}: paired medians ${median(before).toFixed(3)} -> ${median(after).toFixed(3)} ms; exact mass ${expected}`);
  }
});
