import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Model } from '../src/model.mjs';
import { defaultProfile, tinyPack } from '../src/pack.mjs';
import { score } from '../src/feedback.mjs';
import { SearchInterrupted, success } from '../src/search.mjs';

function literal(model, state) {
  const total = model.mass(state.candidates);
  let best = { win: -1, cost: Infinity, guesses: [] };
  for (const guess of state.legal) {
    const buckets = model.partition(state.candidates, guess);
    const win = model.mass(buckets.get(model.perfect) ?? []);
    let cost = total;
    for (const [code, ids] of buckets) if (code !== model.perfect) cost += model.mass(ids);
    if (win > best.win || (win === best.win && cost < best.cost)) best = {win, cost, guesses: [guess]};
    else if (win === best.win && cost === best.cost) best.guesses.push(guess);
  }
  return best;
}

function resultOnly(result) {
  return {win: result.win, cost: result.cost, guesses: result.guesses};
}

test('one-turn exact weighted objective, ties, legal sets and work budgets match feedback partitions', () => {
  for (const mode of ['open', 'hints', 'consistent']) for (const prior of ['uniform', 'frequency']) {
    const model = new Model(tinyPack(), {...defaultProfile, mode, prior, horizon: 2});
    const states = [{...model.initial(), remaining: 1}];
    for (const word of ['allee','belle','plane','slate']) {
      const state = model.observe(model.initial(), word, score(word, 'apple'));
      if (state.candidates.count > 1) states.push(state);
    }
    for (const state of states) {
      const expected = literal(model, state);
      let calls = 0;
      const original = model.partition;
      model.partition = function (...args) { calls++; return original.apply(this, args); };
      const actual = success(model, state);
      model.partition = original;
      assert.deepEqual(resultOnly(actual), expected);
      assert.equal(calls, 0, 'terminal success must not partition feedback');
      assert.equal(actual.branches, state.legal.count);
      assert.throws(() => success(model, state, {workLimit: actual.branches - 1}), SearchInterrupted);
    }
  }
});

test('representative shipped lexicons: terminal feedback scans are unnecessary', () => {
  for (const name of ['en-US-3','en-US-5','en-GB-5']) {
    const pack = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
    const model = new Model(pack, {...defaultProfile, locale:pack.locale, length:pack.length,
      prior:'frequency', horizon:1});
    const state = model.initial();
    // Measure the real product objective against the previous literal feedback
    // partition work. Warm both on a three-letter corpus; report workload-specific timing.
    const t0 = performance.now(), expected = literal(model,state), baseline = performance.now()-t0;
    const samples = [];
    for(let i=0;i<5;i++){
      const start = performance.now();
      assert.deepEqual(resultOnly(success(model,state)), expected);
      samples.push(performance.now()-start);
    }
    samples.sort((a,b)=>a-b);
    const oldPairs = state.legal.count * state.candidates.count;
    console.log(`terminal ${name}: ${oldPairs} -> 0 feedback kernel evaluations; literal ${baseline.toFixed(3)} ms, optimized median ${samples[2].toFixed(3)} ms; exact win ${expected.win}`);
  }
});

test('real frequency bucket monotonicity is not assumed from synthetic ordered input', () => {
  for (const name of ['en-US-3','en-US-5','en-GB-5']) {
    const p = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
    const m = new Model(p, {...defaultProfile, locale:p.locale,length:p.length,prior:'frequency'});
    let wide=0, long=0, total=0;
    for(let j=0;j<64;j++){
      const g=Math.floor(j*m.guesses.length/64);
      for(const ids of m.partition(m.allAnswers,g).values()){
        if(ids.length<64)continue;
        wide++;
        let end=1,direction=0;
        for(;end<ids.length;end++){
          const step=Math.sign(m.weights[ids[end]]-m.weights[ids[end-1]]);
          if(step && direction && step!==direction)break;
          if(step)direction=step;
        }
        total+=end;
        if(end>=32)long++;
      }
    }
    assert.ok(wide>0 && total>=wide);
    console.log(`real ${name} feedback: ${wide} bucket(s) >=64; ${long} monotone prefix(es) >=32, mean ${(total/wide).toFixed(3)}`);
  }
});
