import test from 'node:test';
import assert from 'node:assert/strict';
import {makeProbeCertificate,verifyProbeCertificate} from '../src/probe-study-certificate.mjs';

const words=['aaa','aab','aac','aba','abb','abc','aca','acb'];
const subset=(xs,mask)=>xs.filter((_,i)=>(mask>>i)&1);

test('independent detached replay verifies 3825 fictional puzzle families and collisions',()=>{
  let minimum=0,impossible=0;
  for(let a=1;a<256;a++)for(let g=1;g<16;g++){
    const input={answers:subset(words,a),probes:subset(words.slice(0,4),g)};
    const result=makeProbeCertificate(input);
    assert.equal(result.status,'certificate');
    const replay=verifyProbeCertificate(JSON.parse(JSON.stringify(result.certificate)));
    assert.equal(replay.status,'verified');
    if(replay.kind==='minimum-family')minimum++;else impossible++;
  }
  assert.equal(minimum,3225);
  assert.equal(impossible,600);
});
test('detached verifier rejects lies about optimum, family count, witness and support',()=>{
  const input={answers:words,probes:words}, {certificate}=makeProbeCertificate(input);
  const valid=verifyProbeCertificate(certificate);
  assert.equal(valid.status,'verified');
  assert.equal(verifyProbeCertificate(certificate,{budget:valid.checked-1}).status,'unknown');
  assert.deepEqual(verifyProbeCertificate(certificate,{budget:valid.checked}),valid);
  for(const alter of [
    c=>{c.claim.size++;},
    c=>{c.claim.count='999';},
    c=>{c.claim.witness=[];},
    c=>{c.claim.inclusion[0][1]='999';},
    c=>{c.input.answers.reverse();},
    c=>{c.claim.extra=true;}
  ]){
    const changed=structuredClone(certificate);alter(changed);
    assert.equal(verifyProbeCertificate(changed).status,'invalid');
  }
  const collision=makeProbeCertificate({answers:['aab','aac'],probes:['aaa']}).certificate;
  assert.equal(verifyProbeCertificate(collision).status,'verified');
  const altered=structuredClone(collision);altered.input.probes=['aab'];
  assert.equal(verifyProbeCertificate(altered).status,'invalid');
  assert.equal(makeProbeCertificate(input,{budget:0}).status,'unknown');
});

test('detached verifier independently checks every subset up through hard optimum cardinalities',()=>{
  const dense={answers:['aba','aed','afe','bad','bcb','bdd','bea','bef','cbf','cdc','cef','ded','edb','edf','fac','fcd'],
    probes:['aeb','bca','bce','bea','caa','cad','cbc','cdf','dad','dae','dca','dec','eac','edc','edf','efe','faa','fbc','fcd','feb']};
  const sparse={answers:[...'abcd'].flatMap(a=>[...'abcd'].map(b=>a+b+'x')),
    probes:[...'abcdefghijklmnopqrst'].map(c=>c.repeat(3))};
  for(const [input,size,count,checked] of [[dense,2,'81',211],[sparse,3,'4',1351]]){
    const {certificate}=makeProbeCertificate(input);
    assert.equal(certificate.claim.size,size);
    assert.equal(certificate.claim.count,count);
    assert.deepEqual(verifyProbeCertificate(certificate),{status:'verified',kind:'minimum-family',checked});
    assert.equal(verifyProbeCertificate(certificate,{budget:checked-1}).status,'unknown');
    const falseHigher=structuredClone(certificate);falseHigher.claim.size++;
    assert.equal(verifyProbeCertificate(falseHigher).reason,'smaller distinguishing collection exists');
  }
});
