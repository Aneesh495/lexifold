// Exact robust identification of a finite fictional word-puzzle pool.
// Each pair must receive distinct feedback on at least erased+1 chosen rows.
import {pairSeparationStudy} from './probe-study.mjs';

const MAX_WORK=1_000_000;

export function robustProbeMinimum(input,{erased=0,budget=MAX_WORK}={}) {
  if(!Number.isInteger(erased)||erased<0||erased>3) throw new RangeError('Expected 0–3 erased feedback rows');
  if(!Number.isInteger(budget)||budget<0||budget>MAX_WORK) throw new RangeError('Invalid work budget');
  const {answers,probes,pairs,masks}=pairSeparationStudy(input);
  if(pairs.length===0) return {status:'exact',size:0,witness:[],erased,checked:0};
  const need=erased+1,n=probes.length,m=pairs.length;
  // Precompute remaining available distinctions, not only their union.
  const distinguishes=masks.map(mask=>pairs.map((_,i)=>Number((mask>>BigInt(i))&1n)));
  const suffix=Array.from({length:n+1},()=>new Uint8Array(m));
  for(let i=n-1;i>=0;i--) for(let j=0;j<m;j++) suffix[i][j]=suffix[i+1][j]+distinguishes[i][j];
  const impossible=suffix[0].findIndex(count=>count<need);
  if(impossible!==-1) return {status:'impossible',pair:pairs[impossible].map(i=>answers[i]),
    available:suffix[0][impossible],required:need,erased,checked:0};
  let checked=0;
  const counts=new Uint8Array(m),selected=[];
  const exhausted=Symbol('exhausted');
  function visit(start,left) {
    if(checked>=budget) return exhausted;
    checked++;
    if(left===0) return counts.every(count=>count>=need)?[...selected]:null;
    if(n-start<left||counts.some((count,j)=>count+Math.min(left,suffix[start][j])<need)) return null;
    for(let i=start;i<=n-left;i++){
      selected.push(i);
      for(let j=0;j<m;j++) counts[j]+=distinguishes[i][j];
      const result=visit(i+1,left-1);
      for(let j=0;j<m;j++) counts[j]-=distinguishes[i][j];
      selected.pop();
      if(result!==null)return result;
    }
    return null;
  }
  for(let size=need;size<=n;size++){
    const result=visit(0,size);
    if(result===exhausted)return {status:'unknown',lowerBound:size,erased,checked};
    if(result!==null)return {status:'exact',size,witness:result.map(i=>probes[i]),erased,checked};
  }
  throw new Error('Full collection satisfies all pair multiplicities');
}
