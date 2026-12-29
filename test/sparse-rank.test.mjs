import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Model } from '../src/model.mjs';
import { defaultProfile } from '../src/pack.mjs';
import { rank, listProbes } from '../src/policy.mjs';
import { Scores, score } from '../src/feedback.mjs';

// An independent score-count oracle for cold sparse ranks. All candidates
// and legal probes are evaluated; no feedback for eliminated answers is needed.
test('cold sparse ranking skips eliminated answer scores without changing exact metrics', () => {
  for (const [name, word, code] of [['en-US-5','aalii',0],['en-GB-7','brewery',9]]) {
    const pack = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
    const profile = {...defaultProfile, locale:pack.locale,length:pack.length,prior:'frequency'};
    const model = new Model(pack,profile);
    const state = model.observe(model.initial(),word,code);
    assert.ok(state.candidates.count > 480 && 2 * state.candidates.count < model.answerWords.length);
    const calls = {row:0,kernel:0};
    const original = model.scores.kernel;
    model.scores.kernel = (...args) => {calls.kernel++;return original(...args);};
    const oldRow = model.scores.row.bind(model.scores);
    model.scores.row = (...args) => {calls.row++;return oldRow(...args);};
    const obs = rank(model,state,'entropy',{probeLimit:20,count:100000});
    const ids = [...state.candidates];
    const actions = new Set(ids.map(id => model.answerGuess[id]));
    let probes = 0;
    for (const g of listProbes(model)) if (state.legal.has(g) && !actions.has(g)) {
      actions.add(g); if (++probes === 20) break;
    }
    const total = model.mass(ids);
    const expected = [...actions].map(guess => {
      const bins = new Map();
      for (const id of ids) {
        const code = score(model.guesses[guess], model.answerWords[id]);
        const b = bins.get(code) ?? [0,0];
        b[0]++; b[1] += model.weights[id]; bins.set(code,b);
      }
      let entropy = 0, residual = 0, worst = 0, largestMass = 0;
      for (const [code,[n,w]] of bins) {
        entropy += w*Math.log2(w);
        if (code !== model.perfect) {
          residual += w*n; worst = Math.max(worst,n); largestMass = Math.max(largestMass,w);
        }
      }
      const answer = model.guessAnswer[guess];
      return {guess,bits:Math.log2(total)-entropy/total,mean:residual/total,worst,
        immediate:state.candidates.has(answer)?model.weights[answer]:0,branches:bins.size,largestMass};
    }).sort((a,b)=>b.bits-a.bits || b.immediate-a.immediate || a.mean-b.mean || a.guess-b.guess);
    assert.deepEqual(obs,expected);
    assert.equal(calls.row,0,'cold sparse rank must not materialize full rows');
    assert.equal(calls.kernel,obs.length * state.candidates.count);
    console.log(name, state.candidates.count, model.answerWords.length, obs.length, calls.kernel);
    calls.kernel=0;
    assert.deepEqual(rank(model,state,'entropy',{probeLimit:20,count:100000}), expected);
    assert.equal(calls.kernel,0,'repeat sparse rank must reuse cached selected records');
  }
});

test('dense and already-cached rows remain on the reusable fast path', () => {
  const pack = JSON.parse(readFileSync(new URL('../data/en-US-5.json', import.meta.url)));
  const model = new Model(pack,{...defaultProfile,prior:'frequency'});
  const sparse = model.observe(model.initial(),'aalii',0);
  const ids = [...sparse.candidates];
  const actions = new Set(ids.map(id=>model.answerGuess[id]));
  let n = 0;
  for(const g of listProbes(model)) if(sparse.legal.has(g)&&!actions.has(g)){
    actions.add(g);if(++n===20)break;
  }
  // Warm exactly the required rows and preserve their full capacity.
  for (const g of actions) model.scores.row(g);
  let kernels = 0, rows = 0;
  const kernel = model.scores.kernel, row = model.scores.row.bind(model.scores);
  model.scores.kernel = (...args) => {kernels++;return kernel(...args);};
  model.scores.row = (...args) => {rows++;return row(...args);};
  const warm = rank(model,sparse,'entropy',{probeLimit:20,count:100000});
  assert.equal(rows,0);
  assert.equal(kernels,0);
  const fresh = new Model(pack,{...defaultProfile,prior:'frequency'});
  assert.deepEqual(warm,rank(fresh,fresh.observe(fresh.initial(),'aalii',0),'entropy',{probeLimit:20,count:100000}));
  rows = 0;
  rank(model,model.initial(),'entropy',{probeLimit:0,count:1});
  assert.equal(rows,model.allAnswers.count,'full candidate sets retain dense row reuse');
});

test('partial cache pages are complete on dense read and safe across eviction', () => {
  const words = Array.from({length:600},(_,i)=>i.toString(26).padStart(3,'0').replace(/[0-9a-p]/g,c=>String.fromCharCode(97+parseInt(c,26))));
  const fixtures = [...new Set(words)];
  const scores = new Scores(fixtures,fixtures,3,{bytes:256});
  const into = new Uint8Array(fixtures.length).fill(255);
  scores.selected(0,[1,3,257],into);
  for(const id of [1,3,257]) assert.equal(into[id],score(fixtures[0],fixtures[id]));
  assert.equal(into[2],255);
  assert.equal(scores.get(0,258),score(fixtures[0],fixtures[258]));
  assert.deepEqual([...scores.row(0)],fixtures.map(w=>score(fixtures[0],w)));
});
