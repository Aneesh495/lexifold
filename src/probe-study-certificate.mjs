// Detached verifier for the standalone fictional puzzle study.
// Uses literal feedback and subset enumeration, not the pair bitset or
// the producer's memoized search. A work cap never proves optimality.
import {minimumProbeFamily,probeStudyInput} from './probe-study.mjs';

const SCHEMA='lexifold-finite-probe-study-1';
const keys=(x,names)=>x && typeof x==='object' && !Array.isArray(x) &&
  JSON.stringify(Object.keys(x).sort())===JSON.stringify([...names].sort());
const decimal=s=>typeof s==='string' && /^(0|[1-9][0-9]{0,7})$/.test(s);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export function makeProbeCertificate(input,{budget=1_000_000}={}) {
  const canonical=probeStudyInput(input), result=minimumProbeFamily(canonical,{budget});
  if(result.status==='unknown')return result;
  const claim=result.status==='impossible' ? {kind:'impossible',pair:result.pair} :
    {kind:'minimum-family',size:result.size,witness:result.witness,count:result.count,inclusion:result.inclusion};
  return {status:'certificate',certificate:{schema:SCHEMA,input:canonical,claim},checked:result.checked};
}

function literalFeedback(probe,answer) {
  const copy=[...answer],marks=Array(probe.length).fill(0);
  for(let i=0;i<probe.length;i++) if(probe[i]===answer[i]) {marks[i]=2;copy[i]=null;}
  for(let i=0;i<probe.length;i++) if(marks[i]===0){
    const match=copy.indexOf(probe[i]);
    if(match!==-1){marks[i]=1;copy[match]=null;}
  }
  return marks.join('');
}

export function verifyProbeCertificate(certificate,{budget=1_000_000}={}) {
  if(!Number.isInteger(budget)||budget<0||budget>1_000_000)throw new RangeError('Invalid verifier budget');
  const invalid=reason=>({status:'invalid',reason});
  if(!keys(certificate,['schema','input','claim'])||certificate.schema!==SCHEMA||
     !keys(certificate.input,['answers','probes']))return invalid('schema');
  let input;
  try{input=probeStudyInput(certificate.input);}catch{return invalid('input');}
  if(!equal(input,certificate.input))return invalid('noncanonical input');
  const {answers,probes}=input,claim=certificate.claim;
  if(!claim||typeof claim!=='object')return invalid('claim');
  if(claim.kind==='impossible'){
    if(!keys(claim,['kind','pair'])||!Array.isArray(claim.pair)||claim.pair.length!==2||
       claim.pair[0]>=claim.pair[1]||!claim.pair.every(x=>answers.includes(x)))return invalid('collision pair');
    let checked=0;
    for(const p of probes){
      if(checked>=budget)return {status:'unknown',checked};
      checked++;
      if(literalFeedback(p,claim.pair[0])!==literalFeedback(p,claim.pair[1]))return invalid('pair is separated');
    }
    return {status:'verified',kind:'impossible',checked};
  }
  if(!keys(claim,['kind','size','witness','count','inclusion'])||claim.kind!=='minimum-family'||
     !Number.isInteger(claim.size)||claim.size<0||claim.size>probes.length||
     !decimal(claim.count)||!Array.isArray(claim.witness)||!Array.isArray(claim.inclusion)||
     claim.inclusion.length!==probes.length||
     !claim.inclusion.every((p,i)=>Array.isArray(p)&&p.length===2&&p[0]===probes[i]&&decimal(p[1])))
    return invalid('minimum family shape');
  const matrix=probes.map(p=>answers.map(a=>literalFeedback(p,a)));
  let checked=0,first=null,total=0n,smaller=false,interrupted=false;
  const inclusion=Array(probes.length).fill(0n),selection=[];
  function visit(start,left,size){
    if(left===0){
      if(checked>=budget){interrupted=true;return;}
      checked++;
      const signatures=answers.map((_,i)=>selection.map(j=>matrix[j][i]).join('/'));
      if(new Set(signatures).size!==answers.length)return;
      if(size<claim.size){smaller=true;return;}
      if(first===null)first=selection.map(j=>probes[j]);
      total++;
      for(const j of selection)inclusion[j]++;
      return;
    }
    for(let i=start;i<=probes.length-left;i++){
      selection.push(i);visit(i+1,left-1,size);selection.pop();
      if(smaller||interrupted)return;
    }
  }
  for(let k=0;k<=claim.size;k++){
    visit(0,k,k);
    if(smaller)return invalid('smaller distinguishing collection exists');
    if(interrupted)return {status:'unknown',checked};
  }
  if(first===null || !equal(claim.witness,first) || claim.count!==total.toString() ||
     !equal(claim.inclusion,probes.map((p,i)=>[p,inclusion[i].toString()])))return invalid('family mismatch');
  return {status:'verified',kind:claim.kind,checked};
}
