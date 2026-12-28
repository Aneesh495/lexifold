import assert from 'node:assert/strict';
import test from 'node:test';
import { Model } from '../src/model.mjs';
import { score } from '../src/feedback.mjs';
import { makeTree, policyReplay } from '../src/tree.mjs';

const pack = {version:1,name:'Replay fixture',locale:'en-US',length:3,
  guesses:['abc','abd','acd'],answers:[['abc',1],['abd',2],['acd',3]]};
const profile = {locale:'en-US',length:3,horizon:1,mode:'open',prior:'uniform'};

test('policy replay cannot claim a win before the actual answer is guessed', () => {
  const m = new Model(pack,profile);
  assert.throws(()=>policyReplay(m,'W','case'), /terminal/);
  assert.throws(()=>policyReplay(m,'L','case'), /terminal/);
  const tree=makeTree(m,m.initial(),()=>m.guessId.get('abc')).tree;
  assert.deepEqual(policyReplay(m,tree,'case').map(x=>[x.answer,x.turns,x.success]),
    [['abc',1,true],['abd',1,false],['acd',1,false]]);
  const wrong=structuredClone(tree);
  wrong.b.find(([code])=>code===score('abc','abd'))[1]='W';
  assert.throws(()=>policyReplay(m,wrong,'case'), /terminal/);
  const duplicate=structuredClone(tree);
  duplicate.b.push(duplicate.b[0]);
  assert.throws(()=>policyReplay(m,duplicate,'case'), /duplicate/);
  const missing=structuredClone(tree);
  missing.b.pop();
  assert.throws(()=>policyReplay(m,missing,'case'), /missing/);
});

test('policy replay enforces hard-mode legal guesses after each clue', () => {
  const m = new Model(pack,{...profile,mode:'hints',horizon:2});
  const initial=m.initial();
  const tree=makeTree(m,initial,state=>state===initial?m.guessId.get('abc'):m.answerGuess[[...state.candidates][0]]).tree;
  assert.ok(policyReplay(m,tree,'case').every(x=>x.success));
  const invalid=structuredClone(tree);
  invalid.b.find(([code])=>code===score('abc','abd'))[1].g='acd';
  assert.throws(()=>policyReplay(m,invalid,'case'), /violates earlier clues/);
});
