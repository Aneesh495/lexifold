import test from 'node:test';
import assert from 'node:assert/strict';
import { Model } from '../src/model.mjs';
import { defaultProfile, tinyPack, validatePack } from '../src/pack.mjs';
import { score } from '../src/feedback.mjs';

test('a sparse guess list cannot silently create an undefined corpus member',()=>{
 const p=tinyPack();
 const guesses=p.guesses.slice();
 delete guesses[0];
 assert.throws(()=>validatePack({...p,guesses}),/word|guess/i);
 assert.deepEqual(validatePack(p),p);
});
test('a transcript cannot skip a missing turn during replay',()=>{
 const model=new Model(tinyPack(),defaultProfile,{bytes:0});
 const row={word:'apple',code:score('apple','apply')};
 const sparse=new Array(2);sparse[1]=row;
 assert.throws(()=>model.replay(sparse),/Invalid transcript row/);
 assert.equal(model.replay([row]).history.length,1);
 assert.equal(model.replay([]).history.length,0);
});
