import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRobustProbeCertificate} from '../src/robust-probe-certificate.mjs';
import {replayRobustProbeCertificate} from '../src/robust-probe-replay.mjs';
// Independent literal feedback for replay observations. Consume unmatched
// answer slots; construct the base-three code from the trit list.
function observedCode(probe,answer) {
  const slots=[...answer],marks=Array(probe.length).fill(0);
  for(let i=0;i<probe.length;i++)if(probe[i]===answer[i]){
    slots[i]=null;marks[i]=2;
  }
  for(let i=0;i<probe.length;i++)if(!marks[i]){
    const j=slots.indexOf(probe[i]);if(j!==-1){slots[j]=null;marks[i]=1;}
  }
  return marks.reduce((sum,mark,i)=>sum+mark*3**i,0);
}

test('local certified design replays all permitted missing-row patterns',()=>{
  const input={answers:['aaa','aab','aba','abb','baa','bab','bba','bbb','aac','aca','caa','acc','cac','cca','ccc','abc'],
    probes:['aaa','aab','aba','abb','baa','bab','bba','bbb','aac','aca','caa','acc','cac','cca','ccc','abc','acb','bac','bca','cab']};
  const c=makeRobustProbeCertificate(input,{erased:3}).certificate;
  const {witness}=c.claim;let checked=0;
  for(const answer of input.answers)for(let mask=0;mask<2**witness.length;mask++){
    const kept=witness.filter((_,i)=>mask&(1<<i));
    if(witness.length-kept.length>c.erased)continue;
    const rows=kept.map(probe=>[probe,observedCode(probe,answer)]);
    const r=replayRobustProbeCertificate(c,rows);
    assert.equal(r.status,'unique');assert.equal(r.answer,answer);
    assert.deepEqual(r.missing,witness.filter(p=>!kept.includes(p)));
    checked++;
  }
  assert.equal(checked,416);
});
test('local replay rejects altered, contradictory and over-erased observations',()=>{
  const c=makeRobustProbeCertificate({answers:['aaa','bbb'],probes:['aaa','aba','bbb']},{erased:1}).certificate;
  assert.equal(replayRobustProbeCertificate(c,[]).status,'unknown');
  assert.equal(replayRobustProbeCertificate(c,[['aaa',1]]).status,'contradiction');
  assert.equal(replayRobustProbeCertificate(c,[['aaa',0],['aaa',26]]).status,'invalid');
  assert.equal(replayRobustProbeCertificate(c,[['ccc',0]]).status,'invalid');
  assert.equal(replayRobustProbeCertificate(c,[['aaa',27]]).status,'invalid');
  assert.equal(replayRobustProbeCertificate(c,[['aaa',0.5]]).status,'invalid');
  assert.equal(replayRobustProbeCertificate(c,[['aaa',0]],{budget:0}).status,'unknown');
  const bad=structuredClone(c);bad.claim.witness.reverse();
  assert.equal(replayRobustProbeCertificate(bad,[['aaa',0]]).status,'invalid');
});
