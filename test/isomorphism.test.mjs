import test from 'node:test';
import assert from 'node:assert/strict';
import {auditFeedbackTransform} from '../src/isomorphism.mjs';

const words=Array.from({length:81},(_,id)=>Array.from({length:4},(_,j)=>'abc'[Math.floor(id/3**j)%3]).join(''));
const letters='bcadefghijklmnopqrstuvwxyz';

test('global letter relabeling preserves all ordered feedback',()=>{
  const report=auditFeedbackTransform(words,{letters,positions:[0,1,2,3]});
  assert.equal(report.pairs,6561);
  assert.equal(report.mismatches,0);
  assert.equal(report.counterexample,null);
});

test('coordinate reversal is not generally an isomorphism with repeated letters',()=>{
  const report=auditFeedbackTransform(words,{positions:[3,2,1,0]});
  assert.equal(report.mismatches,1560);
  assert.notDeepEqual(report.counterexample.expected,report.counterexample.actual);
  // The same coordinate transform is valid for this distinct-letter-only cohort.
  assert.equal(auditFeedbackTransform(['abcd','bcda','dcba'],{positions:[3,2,1,0]}).mismatches,0);
});

test('audit is bounded and rejects nonbijective transformations',()=>{
  for(const transform of [{letters:'a'.repeat(26)},{positions:[0,1,1,3]},{positions:[0,1,2,4]}]){
    assert.throws(()=>auditFeedbackTransform(words,transform),/bijection/);
  }
  assert.throws(()=>auditFeedbackTransform(['aaaa','aaaa'],{}),/unique/);
});
