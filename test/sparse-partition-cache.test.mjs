import test from 'node:test';
import assert from 'node:assert/strict';
import { Scores, score } from '../src/feedback.mjs';
import { Model } from '../src/model.mjs';
import { defaultProfile, tinyPack } from '../src/pack.mjs';

const words=Array.from({length:600},(_,i)=>String.fromCharCode(97+Math.floor(i/676),97+Math.floor(i/26)%26,97+i%26));
test('sparse direct lookups fill only requested records and dense traversal completes the pages',()=>{
  const scores=new Scores(words,words,3,{bytes:768});
  let calls=0;const kernel=scores.kernel;scores.kernel=(...args)=>{calls++;return kernel(...args);};
  const ids=[0,2,255,256,599];
  for(const i of ids)assert.equal(scores.get(1,i),score(words[1],words[i]));
  assert.equal(calls,ids.length);
  for(const i of ids)assert.equal(scores.get(1,i),score(words[1],words[i]));
  assert.equal(calls,ids.length);
  assert.deepEqual([...scores.row(1)],words.map(w=>score(words[1],w)));
  assert.equal(calls,words.length);
  assert.ok(scores.cache.size<=scores.limit);
});

test('sparse native partition uses the same cache and preserves literal ordered buckets',()=>{
  const model=new Model(tinyPack(),defaultProfile);
  const ids=[...model.initial().candidates];
  let calls=0;const kernel=model.scores.kernel;
  model.scores.kernel=(...args)=>{calls++;return kernel(...args);};
  const expected=new Map();
  for(const id of ids){
    const code=score(model.guesses[0],model.answerWords[id]);
    if(!expected.has(code))expected.set(code,[]);
    expected.get(code).push(id);
  }
  assert.deepEqual(model.partition(ids,0),expected);
  assert.equal(calls,ids.length);
  assert.deepEqual(model.partition(ids,0),expected);
  assert.equal(calls,ids.length);
  assert.deepEqual(model.partition(ids,0,true),expected);
  assert.equal(calls,ids.length);
});

test('zero cache dense rows compute each record once',()=>{
  const scores=new Scores(words,words,3,{bytes:0});
  let calls=0;const kernel=scores.kernel;scores.kernel=(...args)=>{calls++;return kernel(...args);};
  assert.deepEqual([...scores.row(2)],words.map(w=>score(words[2],w)));
  assert.equal(calls,words.length);
});
