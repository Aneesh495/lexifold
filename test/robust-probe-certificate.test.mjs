import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRobustProbeCertificate,verifyRobustProbeCertificate} from '../src/robust-probe-certificate.mjs';
const words=['aaa','aab','aba','abb','baa','bab','bba','bbb'];
test('detached robust certificate agrees across 510 claim fixtures',()=>{
  let controls=0;
  for(let mask=1;mask<256;mask++){
    const answers=words.filter((_,i)=>mask&(1<<i));
    const input={answers,probes:words.slice(0,4)};
    for(const erased of [0,1]){
      const made=makeRobustProbeCertificate(input,{erased});
      assert.equal(made.status,'certificate');
      assert.equal(verifyRobustProbeCertificate(JSON.parse(JSON.stringify(made.certificate))).status,'verified');
      controls++;
    }
  }
  assert.equal(controls,510);
});
test('modified witnesses and claims cannot be verified',()=>{
  const input={answers:['aaa','bbb'],probes:['aaa','aba','bbb']};
  const c=makeRobustProbeCertificate(input,{erased:1}).certificate;
  assert.equal(verifyRobustProbeCertificate(c,{budget:0}).status,'unknown');
  assert.equal(makeRobustProbeCertificate(input,{erased:1,budget:0}).status,'unknown');
  for(const mutate of [
    x=>x.claim.witness.reverse(),
    x=>x.claim.witness=['aba','bbb'],
    x=>{x.claim.size=1;x.claim.witness=['aaa'];},
    x=>{x.claim.size=3;x.claim.witness=['aaa','aba','bbb'];},
    x=>x.erased=3,
    x=>x.input.answers.reverse(),
    x=>x.schema='different',
    x=>x.claim.extra=true,
  ]){
    const bad=structuredClone(c);mutate(bad);
    assert.equal(verifyRobustProbeCertificate(bad).status,'invalid');
  }
  const impossible=makeRobustProbeCertificate(input,{erased:3}).certificate;
  assert.equal(verifyRobustProbeCertificate(impossible).status,'verified');
  impossible.claim.available--;
  assert.equal(verifyRobustProbeCertificate(impossible).status,'invalid');
});

test('full bounded 16-answer 20-probe robustness curve is independently verified',()=>{
  const input={answers:['aaa','aab','aba','abb','baa','bab','bba','bbb','aac','aca','caa','acc','cac','cca','ccc','abc'],
    probes:['aaa','aab','aba','abb','baa','bab','bba','bbb','aac','aca','caa','acc','cac','cca','ccc','abc','acb','bac','bca','cab']};
  for(let erased=0;erased<=3;erased++){
    const made=makeRobustProbeCertificate(input,{erased});
    assert.equal(made.certificate.claim.size,2+erased);
    assert.equal(verifyRobustProbeCertificate(made.certificate).status,'verified');
  }
});
