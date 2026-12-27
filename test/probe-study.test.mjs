import test from 'node:test';
import assert from 'node:assert/strict';
import {minimumProbeStudy,pairSeparationStudy} from '../src/probe-study.mjs';

const words=['aaa','aab','aac','aba','abb','abc','aca','acb'];
const subset=(xs,mask)=>xs.filter((_,i)=>(mask>>i)&1);
function literalScore(g,a) {
  const result=Array(g.length).fill(0),available=[...a];
  for(let i=0;i<g.length;i++) if(g[i]===a[i]){result[i]=2;available[i]=null;}
  for(let i=0;i<g.length;i++) if(!result[i]){
    const p=available.indexOf(g[i]);if(p!==-1){result[i]=1;available[p]=null;}
  }
  return result.join('');
}
function separates(a,probes) {
  const keys=a.map(w=>probes.map(p=>literalScore(p,w)).join('/'));
  return new Set(keys).size===a.length;
}
function oracle(a,p) {
  const found=[];
  for(let i=0;i<2**p.length;i++){const q=subset(p,i);if(separates(a,q))found.push(q);}
  found.sort((x,y)=>x.length-y.length||x.join('/').localeCompare(y.join('/')));
  return found[0]??null;
}
test('nonadaptive minimum probe set agrees with literal independent subsets on 3825 fictional games',()=>{
  let exact=0,impossible=0;
  for(let a=1;a<256;a++) for(let g=1;g<16;g++){
    const answers=subset(words,a),probes=subset(words.slice(0,4),g);
    const expected=oracle(answers,probes),actual=minimumProbeStudy({answers,probes});
    if(expected===null){
      impossible++;
      assert.equal(actual.status,'impossible');
      assert.ok(actual.pair.every(x=>answers.includes(x)));
      assert.equal(separates(actual.pair,probes),false);
    }else{
      exact++;
      assert.equal(actual.status,'exact');
      assert.equal(actual.size,expected.length);
      assert.deepEqual(actual.witness,expected);
    }
  }
  assert.equal(exact+impossible,3825);
  assert.ok(exact>0&&impossible>0);
});
test('finite work exhaustion is unknown and exact result is order invariant',()=>{
  const input={answers:words,probes:words};
  const result=minimumProbeStudy(input);
  assert.equal(result.status,'exact');
  assert.deepEqual(minimumProbeStudy({answers:[...words].reverse(),probes:[...words].reverse()}),result);
  assert.equal(minimumProbeStudy(input,{budget:result.checked-1}).status,'unknown');
  assert.deepEqual(minimumProbeStudy(input,{budget:result.checked}),result);
  assert.deepEqual(minimumProbeStudy({answers:['aaa'],probes:[]}),{status:'exact',size:0,witness:[],checked:0});
  assert.equal(minimumProbeStudy({answers:['aaa','bbb'],probes:[]}).status,'impossible');
  assert.throws(()=>pairSeparationStudy({answers:['aaa','aaa'],probes:[]}),RangeError);
  assert.throws(()=>pairSeparationStudy({answers:['aaa'],probes:['bb']}),RangeError);
});
