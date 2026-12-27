import test from 'node:test';
import assert from 'node:assert/strict';
import {minimumProbeStudy,pairSeparationStudy,minimumProbeFamily,probeFamilyAt,probeFamilyRank} from '../src/probe-study.mjs';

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
  assert.equal(exact,3225);
  assert.equal(impossible,600);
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


test('all cardinality-optimal families and per-probe support match literal enumeration',()=>{
  let families=0,incidences=0;
  for(let a=1;a<256;a++)for(let g=1;g<16;g++){
    const answers=subset(words,a),probes=subset(words.slice(0,4),g);
    const valid=[];
    for(let mask=0;mask<2**probes.length;mask++){
      const q=subset(probes,mask);
      if(separates(answers,q))valid.push(q);
    }
    const actual=minimumProbeFamily({answers,probes});
    if(!valid.length){assert.equal(actual.status,'impossible');continue;}
    const size=Math.min(...valid.map(q=>q.length)),optimal=valid.filter(q=>q.length===size);
    assert.equal(actual.status,'exact');
    assert.equal(actual.size,size);
    assert.equal(actual.count,String(optimal.length));
    assert.deepEqual(actual.inclusion,probes.map(p=>[p,String(optimal.filter(q=>q.includes(p)).length)]));
    families+=optimal.length;
    incidences+=optimal.length*size;
    assert.equal(actual.inclusion.reduce((acc,[,n])=>acc+BigInt(n),0n),BigInt(actual.count)*BigInt(size));
  }
  assert.equal(families,5038);
  assert.equal(incidences,5708);
});
test('family budget does not expose a partial count as exact',()=>{
  const input={answers:words,probes:words};
  const complete=minimumProbeFamily(input);
  assert.equal(complete.status,'exact');
  assert.equal(minimumProbeFamily(input,{budget:complete.checked-1}).status,'unknown');
  const bounded=minimumProbeFamily(input,{budget:minimumProbeStudy(input).checked});
  assert.deepEqual(bounded,{status:'unknown',minimum:complete.size,checked:minimumProbeStudy(input).checked});
  assert.deepEqual(minimumProbeFamily(input,{budget:complete.checked}),complete);
});


test('memoized rank and unrank enumerate the independent ordered optimal collections',()=>{
  let checked=0;
  for(let a=1;a<256;a++)for(let g=1;g<16;g++){
    const answers=subset(words,a),probes=subset(words.slice(0,4),g),input={answers,probes};
    const valid=[];
    for(let mask=0;mask<2**probes.length;mask++){
      const q=subset(probes,mask);
      if(separates(answers,q))valid.push(q);
    }
    if(!valid.length)continue;
    const size=Math.min(...valid.map(q=>q.length));
    const optimal=valid.filter(q=>q.length===size).sort((a,b)=>a.join('/').localeCompare(b.join('/')));
    for(let i=0;i<optimal.length;i++){
      const row=probeFamilyAt(input,String(i));
      assert.equal(row.status,'exact');
      assert.equal(row.count,String(optimal.length));
      assert.deepEqual(row.selection,optimal[i]);
      const inverse=probeFamilyRank(input,[...row.selection].reverse());
      assert.equal(inverse.rank,String(i));
      assert.equal(inverse.count,row.count);
      checked++;
    }
  }
  assert.equal(checked,5038);
});
test('index rejects malformed, out-of-range and non-optimal selections',()=>{
  const input={answers:words,probes:words};
  const a=probeFamilyAt(input,'0');
  assert.equal(a.status,'exact');
  assert.equal(probeFamilyAt(input,'0',{budget:a.checked-1}).status,'unknown');
  assert.deepEqual(probeFamilyAt(input,'0',{budget:a.checked}),a);
  assert.throws(()=>probeFamilyAt(input,'01'),RangeError);
  assert.throws(()=>probeFamilyAt(input,a.count),RangeError);
  assert.throws(()=>probeFamilyRank(input,words),RangeError);
  assert.throws(()=>probeFamilyRank(input,['aaa','aaa']),RangeError);
});

test('full bounded 16-answer 20-probe controls include redundant probes and dense optimal families',()=>{
  const dense={answers:['aba','aed','afe','bad','bcb','bdd','bea','bef','cbf','cdc','cef','ded','edb','edf','fac','fcd'],
    probes:['aeb','bca','bce','bea','caa','cad','cbc','cdf','dad','dae','dca','dec','eac','edc','edf','efe','faa','fbc','fcd','feb']};
  const d=minimumProbeFamily(dense);
  assert.equal(d.size,2);
  assert.equal(d.count,'81');
  assert.deepEqual(d.inclusion.map(([,n])=>Number(n)),[17,15,8,15,5,9,5,6,7,7,7,6,9,4,8,5,7,7,5,10]);
  assert.deepEqual(probeFamilyAt(dense,'0').selection,['aeb','bca']);
  assert.deepEqual(probeFamilyAt(dense,'80').selection,['faa','feb']);
  const sparse={answers:[...'abcd'].flatMap(a=>[...'abcd'].map(b=>a+b+'x')),
    probes:[...'abcdefghijklmnopqrst'].map(c=>c.repeat(3))};
  const family=minimumProbeFamily(sparse);
  assert.equal(family.size,3);
  assert.equal(family.count,'4');
  assert.deepEqual(family.inclusion.map(([,n])=>n),[...Array(4).fill('3'),...Array(16).fill('0')]);
  assert.deepEqual(probeFamilyAt(sparse,'0').selection,['aaa','bbb','ccc']);
  assert.deepEqual(probeFamilyAt(sparse,'3').selection,['bbb','ccc','ddd']);
  assert.equal(probeFamilyRank(sparse,['ddd','bbb','ccc']).rank,'3');
  assert.equal(minimumProbeFamily(sparse,{budget:family.checked-1}).status,'unknown');
});

test('sparse fictional study word arrays do not invent empty probes', () => {
  const sparse = Array(1);
  assert.throws(() => pairSeparationStudy({answers:['abc'],probes:sparse}), RangeError);
  assert.throws(() => minimumProbeStudy({answers:['abc'],probes:sparse}), RangeError);
  assert.throws(() => minimumProbeStudy({answers:['abc', , 'def'],probes:[]}), RangeError);
  assert.deepEqual(minimumProbeStudy({answers:['abc'],probes:[]}),
    {status:'exact',size:0,witness:[],checked:0});
});
