import test from 'node:test';
import assert from 'node:assert/strict';
import {robustProbeMinimum} from '../src/robust-probe-study.mjs';
import {minimumProbeStudy} from '../src/probe-study.mjs';

// Independent literal scorer consumes unmatched answer indices.
function literal(guess,answer){
  const used=Array(answer.length).fill(false),out=Array(answer.length).fill(0);
  for(let i=0;i<guess.length;i++)if(guess[i]===answer[i]){used[i]=true;out[i]=2;}
  for(let i=0;i<guess.length;i++)if(!out[i]){
    const j=Array.from(answer).findIndex((c,j)=>!used[j]&&c===guess[i]);
    if(j>=0){used[j]=true;out[i]=1;}
  }
  return out.join('');
}
function subsets(xs){
  return Array.from({length:2**xs.length},(_,mask)=>xs.filter((_,i)=>mask&(1<<i)));
}
function survives(answers,chosen,erased){
  return subsets(chosen).filter(deleted=>deleted.length<=erased).every(deleted=>{
    const remaining=chosen.filter(p=>!deleted.includes(p));
    const signatures=answers.map(a=>remaining.map(p=>literal(p,a)).join('/'));
    return new Set(signatures).size===answers.length;
  });
}
function oracle(input,erased){
  return subsets(input.probes).filter(s=>survives(input.answers,s,erased))
    .sort((a,b)=>a.length-b.length||a.join(',').localeCompare(b.join(',')))[0];
}
test('robust fictional probe minima match literal erased-row enumeration',()=>{
  const alphabet=['aaa','aab','aba','abb','baa','bab','bba','bbb'];
  let controls=0;
  for(const answers of subsets(alphabet).filter(a=>a.length>0&&a.length<=3)){
    const probes=alphabet.filter((_,i)=>i%2===answers.length%2);
    const input={answers,probes};
    for(let erased=0;erased<=2;erased++){
      const expected=oracle(input,erased),actual=robustProbeMinimum(input,{erased});
      if(expected){
        assert.equal(actual.status,'exact');assert.deepEqual(actual.witness,expected);
        assert(survives(answers,actual.witness,erased));
        if(!erased)assert.equal(actual.size,minimumProbeStudy(input).size);
      }else{
        assert.equal(actual.status,'impossible');
        assert(actual.available<actual.required);
        assert.equal(probes.filter(p=>literal(p,actual.pair[0])!==literal(p,actual.pair[1])).length,actual.available);
      }
      controls++;
    }
  }
  assert.equal(controls,276);
});
test('bounded unknown and singleton are not impossible or fake optima',()=>{
  const input={answers:['aaa','bbb'],probes:['aaa','bbb','aba']};
  assert.deepEqual(robustProbeMinimum(input,{erased:1,budget:0}),{status:'unknown',lowerBound:2,erased:1,checked:0});
  assert.deepEqual(robustProbeMinimum({answers:['aaa'],probes:[]},{erased:3,budget:0}),{status:'exact',size:0,witness:[],erased:3,checked:0});
  assert.throws(()=>robustProbeMinimum(input,{erased:4}));
  assert.throws(()=>robustProbeMinimum(input,{budget:-1}));
  assert.deepEqual(robustProbeMinimum(input,{erased:1}).witness,['aaa','aba']);
});
