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

// Control copied from the previously shipped bounded heap path, not a full sort.
function priorHeapMass(model, ids, keep) {
  if (keep >= ids.length) return model.mass(ids);
  if (keep === 0) return 0;
  if (keep === 1) {
    let largest = 0;
    for (const id of ids) largest = Math.max(largest, model.weights[id]);
    return largest;
  }
  // Sorting is simpler for short or dense selections.
  if (ids.length < 64 || keep * 4 >= ids.length) {
    return [...ids].sort((a, b) => model.weights[b] - model.weights[a])
      .slice(0, keep).reduce((sum, id) => sum + model.weights[id], 0);
  }
  const heap = [];
  for (const id of ids) {
    const value = model.weights[id];
    if (heap.length < keep) {
      let i = heap.length;
      heap.push(value);
      while (i > 0) {
        const parent = (i - 1) >>> 1;
        if (heap[parent] <= heap[i]) break;
        [heap[parent], heap[i]] = [heap[i], heap[parent]];
        i = parent;
      }
    } else if (value > heap[0]) {
      heap[0] = value;
      let i = 0;
      while (2 * i + 1 < heap.length) {
        let child = 2 * i + 1;
        if (child + 1 < heap.length && heap[child + 1] < heap[child]) child++;
        if (heap[i] <= heap[child]) break;
        [heap[i], heap[child]] = [heap[child], heap[i]];
        i = child;
      }
    }
  }
  return heap.reduce((sum, value) => sum + value, 0);
}


test('monotone prefix windows match literal sort and prior heap on ordered, tied and broken runs', () => {
  let checked = 0;
  for (let seed = 1; seed <= 48; seed++) {
    for (const n of [64, 127, 256, 997]) {
      for (const split of [1, Math.floor(n / 4), n - 1, n]) {
        const {model, ids} = makeWeights(n, seed);
        const prefix = model.weights.slice(0, split).sort((x,y) => seed % 2 ? x - y : y - x);
        if (seed % 3 === 0) prefix.fill(seed);
        model.weights.splice(0, split, ...prefix);
        for (const k of [2, 7, Math.floor(n / 8), Math.floor(n / 2)]) {
          const expected = literalMass(model, ids, k);
          assert.equal(priorHeapMass(model, ids, k), expected);
          assert.equal(topMass(model, ids, k), expected);
          checked++;
        }
      }
    }
  }
  console.log('monotone prefix exact controls:', checked);
});

test('paired distribution-sensitive prefix mass benchmark against shipped heap', () => {
  const n = 12000, k = 32;
  for (const kind of ['random','ascending','descending','tied','late-break','dense-ascending']) {
    const {model, ids} = makeWeights(n, 1729);
    if (kind === 'ascending' || kind === 'dense-ascending') model.weights.sort((a,b)=>a-b);
    if (kind === 'descending') model.weights.sort((a,b)=>b-a);
    if (kind === 'tied') model.weights.fill(9);
    if (kind === 'late-break') {
      model.weights.sort((a,b)=>a-b);
      model.weights[n-1] = 1;
    }
    const cap = kind === 'dense-ascending' ? n / 2 : k;
    const expected = literalMass(model, ids, cap);
    const timed = fn => {
      const begin = performance.now();
      let value;
      for (let repeat = 0; repeat < 16; repeat++) value = fn(model,ids,cap);
      assert.equal(value,expected);
      return performance.now() - begin;
    };
    timed(priorHeapMass); timed(topMass);
    const before=[],after=[];
    for (let trial=0;trial<6;trial++) {
      if (trial%2) { after.push(timed(topMass)); before.push(timed(priorHeapMass)); }
      else { before.push(timed(priorHeapMass)); after.push(timed(topMass)); }
    }
    const median = values => values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
    console.log(`monotone prefix ${kind} n=${n} k=${cap}: ${median(before).toFixed(3)} -> ${median(after).toFixed(3)} ms (16 selections); exact mass ${expected}`);
  }
});
