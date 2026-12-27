// Standalone finite combinatorial study of fictional word-puzzle feedback.
// A fixed collection of probes identifies a hidden answer exactly when
// every pair of candidate words is separated by at least one feedback code.
// This is nonadaptive and does not model guess order, win turns, or outside games.
import { score } from './feedback.mjs';

const MAX_ANSWERS=16, MAX_PROBES=20, MAX_WORK=1_000_000;

function canonicalWords(words, limit, length, name) {
  if (!Array.isArray(words) || words.length > limit ||
      Array.from(words).some(w=>typeof w!=='string' || !/^[a-z]{3,8}$/.test(w) || w.length!==length) ||
      new Set(words).size !== words.length) throw new RangeError('Invalid '+name);
  return [...words].sort();
}

export function probeStudyInput(input) {
  if (!input || !Array.isArray(input.answers) || !input.answers.length ||
      typeof input.answers[0] !== 'string') throw new RangeError('Expected finite fictional answer words');
  const length=input.answers[0].length;
  return {answers:canonicalWords(input.answers,MAX_ANSWERS,length,'answers'),
    probes:canonicalWords(input.probes,MAX_PROBES,length,'probes')};
}

export function pairSeparationStudy(input) {
  const {answers,probes}=probeStudyInput(input);
  const pairs=[];
  for(let i=0;i<answers.length;i++) for(let j=i+1;j<answers.length;j++) pairs.push([i,j]);
  const masks=probes.map(probe=>{
    const codes=answers.map(answer=>score(probe,answer));
    return pairs.reduce((m,[i,j],id)=>codes[i]!==codes[j] ? m | (1n<<BigInt(id)):m,0n);
  });
  const full=(1n<<BigInt(pairs.length))-1n;
  const suffix=Array(masks.length+1).fill(0n);
  for(let i=masks.length-1;i>=0;i--) suffix[i]=suffix[i+1]|masks[i];
  return {answers,probes,pairs,masks,full,suffix};
}

export function minimumProbeStudy(input,{budget=MAX_WORK}={}) {
  if(!Number.isInteger(budget)||budget<0||budget>MAX_WORK) throw new RangeError('Invalid work budget');
  const data=pairSeparationStudy(input),{answers,probes,pairs,masks,full,suffix}=data;
  if(full===0n) return {status:'exact',size:0,witness:[],checked:0};
  if(suffix[0]!==full) {
    const id=pairs.findIndex((_,i)=>(suffix[0]&(1n<<BigInt(i)))===0n);
    return {status:'impossible',pair:pairs[id].map(i=>answers[i]),checked:0};
  }
  let checked=0;
  const chosen=[];
  const exhausted=Symbol('exhausted');
  function visit(start,left,mask) {
    if(checked>=budget) return exhausted;
    checked++;
    if(left===0) return mask===full ? [...chosen] : null;
    if(masks.length-start<left || (mask|suffix[start])!==full) return null;
    for(let i=start;i<=masks.length-left;i++) {
      chosen.push(i);
      const result=visit(i+1,left-1,mask|masks[i]);
      chosen.pop();
      if(result!==null) return result;
    }
    return null;
  }
  for(let size=1;size<=probes.length;size++){
    const result=visit(0,size,0n);
    if(result===exhausted) return {status:'unknown',lowerBound:size,checked};
    if(result!==null) return {status:'exact',size,witness:result.map(i=>probes[i]),checked};
  }
  throw new Error('Complete pair union must provide a distinguishing collection');
}


// Exact counts for all cardinality-optimal fixed probe collections, not
// merely one minimum witness. Enumerate canonical subsets without storing
// the whole family, and keep each probe's exact marginal inclusion count.
export function minimumProbeFamily(input,{budget=MAX_WORK}={}) {
  const minimum=minimumProbeStudy(input,{budget});
  if(minimum.status!=='exact') return minimum;
  const {probes,masks,suffix,full}=pairSeparationStudy(input);
  const size=minimum.size;
  if(size===0) return {...minimum,count:'1',inclusion:probes.map(probe=>[probe,'0'])};
  let checked=minimum.checked,count=0n;
  const selected=[],inclusion=Array(probes.length).fill(0n);
  let interrupted=false;
  function visit(start,left,mask) {
    if(checked>=budget){interrupted=true;return;}
    checked++;
    if(left===0){
      if(mask===full){
        count++;
        for(const i of selected) inclusion[i]++;
      }
      return;
    }
    if(masks.length-start<left || (mask|suffix[start])!==full)return;
    for(let i=start;i<=masks.length-left;i++){
      selected.push(i);visit(i+1,left-1,mask|masks[i]);selected.pop();
      if(interrupted)return;
    }
  }
  visit(0,size,0n);
  if(interrupted)return {status:'unknown',minimum:size,checked};
  return {...minimum,checked,count:count.toString(),inclusion:probes.map((p,i)=>[p,inclusion[i].toString()])};
}


// Memoized include/exclude suffix counts form an independent exact index
// over the minimum-cardinality family. No list of optimal collections is
// needed even when many distinct subsets reach the same separation mask.
function indexFamily(input,budget) {
  const minimum=minimumProbeStudy(input,{budget});
  if(minimum.status!=='exact')return {result:minimum};
  const data=pairSeparationStudy(input),{masks,suffix,full}=data;
  let checked=minimum.checked;
  const memo=new Map(),stop=Symbol('budget');
  function countAt(i,left,mask){
    const key=i+'/'+left+'/'+mask;
    if(memo.has(key))return memo.get(key);
    if(checked>=budget)throw stop;
    checked++;
    let count;
    if(left===0)count=mask===full?1n:0n;
    else if(masks.length-i<left || (mask|suffix[i])!==full)count=0n;
    else count=countAt(i+1,left-1,mask|masks[i])+countAt(i+1,left,mask);
    memo.set(key,count);
    return count;
  }
  try {
    const total=countAt(0,minimum.size,0n);
    return {data,minimum,countAt,total,checked};
  }catch(error){
    if(error!==stop)throw error;
    return {result:{status:'unknown',minimum:minimum.size,checked}};
  }
}

export function probeFamilyAt(input,rank,{budget=MAX_WORK}={}) {
  if(typeof rank!=='string' || !/^(0|[1-9][0-9]{0,7})$/.test(rank))
    throw new RangeError('Expected canonical decimal family index');
  const index=indexFamily(input,budget);
  if(index.result)return index.result;
  const {data,minimum,countAt,total,checked}=index;
  let remaining=BigInt(rank);
  if(remaining>=total)throw new RangeError('Family index out of range');
  const selection=[];
  let i=0,left=minimum.size,mask=0n;
  while(left){
    const withCurrent=countAt(i+1,left-1,mask|data.masks[i]);
    if(remaining<withCurrent){
      selection.push(data.probes[i]);mask|=data.masks[i];left--;
    }else remaining-=withCurrent;
    i++;
  }
  return {status:'exact',size:minimum.size,count:total.toString(),rank,selection,checked};
}

export function probeFamilyRank(input,selection,{budget=MAX_WORK}={}) {
  const data=pairSeparationStudy(input);
  if(!Array.isArray(selection)||new Set(selection).size!==selection.length||
      selection.some(p=>!data.probes.includes(p)))throw new RangeError('Expected distinct study probes');
  const index=indexFamily(input,budget);
  if(index.result)return index.result;
  const {minimum,countAt,total,checked}=index;
  if(selection.length!==minimum.size)throw new RangeError('Collection is not cardinality-optimal');
  const wanted=new Set(selection);
  const covered=data.probes.reduce((m,p,i)=>wanted.has(p)?m|data.masks[i]:m,0n);
  if(covered!==data.full)throw new RangeError('Collection does not separate every pair');
  let rank=0n,left=minimum.size,mask=0n;
  for(let i=0;left;i++){
    if(wanted.has(data.probes[i])){mask|=data.masks[i];left--;}
    else rank+=countAt(i+1,left-1,mask|data.masks[i]);
  }
  return {status:'exact',size:minimum.size,count:total.toString(),rank:rank.toString(),
    selection:[...selection].sort(),checked};
}
