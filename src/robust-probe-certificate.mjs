// Portable certificates for bounded fictional puzzle designs.
// Verifier independently replays literal feedback and enumerates smaller
// selections; it never trusts the producer's multicover pruning.
import {probeStudyInput} from './probe-study.mjs';
import {robustProbeMinimum} from './robust-probe-study.mjs';

const SCHEMA='lexifold-fictional-erasure-1',MAX_WORK=1_000_000;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const keys=(x,ns)=>x&&typeof x==='object'&&!Array.isArray(x)&&equal(Object.keys(x).sort(),[...ns].sort());
const validErased=k=>Number.isInteger(k)&&k>=0&&k<=3;
const invalid=reason=>({status:'invalid',reason});

export function makeRobustProbeCertificate(input,{erased=0,budget=MAX_WORK}={}){
  const canonical=probeStudyInput(input);
  const result=robustProbeMinimum(canonical,{erased,budget});
  if(result.status==='unknown')return result;
  const claim=result.status==='impossible'
    ? {kind:'impossible',pair:result.pair,available:result.available}
    : {kind:'minimum',size:result.size,witness:result.witness};
  return {status:'certificate',certificate:{schema:SCHEMA,input:canonical,erased,claim},checked:result.checked};
}
function literalFeedback(probe,answer){
  const available=[...answer],marks=Array(probe.length).fill(0);
  for(let i=0;i<probe.length;i++)if(probe[i]===answer[i]){available[i]=null;marks[i]=2;}
  for(let i=0;i<probe.length;i++)if(!marks[i]){
    const j=available.indexOf(probe[i]);if(j!==-1){available[j]=null;marks[i]=1;}
  }
  return marks.join('');
}
export function verifyRobustProbeCertificate(certificate,{budget=MAX_WORK}={}){
  if(!Number.isInteger(budget)||budget<0||budget>MAX_WORK)throw new RangeError('Invalid verifier budget');
  if(!keys(certificate,['schema','input','erased','claim'])||certificate.schema!==SCHEMA||
      !keys(certificate.input,['answers','probes'])||!validErased(certificate.erased))return invalid('schema');
  let input;
  try{input=probeStudyInput(certificate.input);}catch{return invalid('input');}
  if(!equal(input,certificate.input))return invalid('noncanonical input');
  const {answers,probes}=input,{claim,erased}=certificate;
  const target=erased+1;
  if(claim?.kind==='impossible'){
    if(!keys(claim,['kind','pair','available'])||!Array.isArray(claim.pair)||claim.pair.length!==2||
       !claim.pair.every(x=>answers.includes(x))||claim.pair[0]>=claim.pair[1]||
       !Number.isInteger(claim.available)||claim.available<0||claim.available>=target)return invalid('impossible witness shape');
    let count=0,checked=0;
    for(const p of probes){
      if(checked>=budget)return {status:'unknown',checked};
      checked++;
      if(literalFeedback(p,claim.pair[0])!==literalFeedback(p,claim.pair[1]))count++;
    }
    return count===claim.available?{status:'verified',kind:'impossible',checked}:invalid('impossibility count');
  }
  if(!keys(claim,['kind','size','witness'])||claim.kind!=='minimum'||!Number.isInteger(claim.size)||
    claim.size<0||claim.size>probes.length||!Array.isArray(claim.witness)||claim.witness.length!==claim.size||
    !claim.witness.every((p,i)=>probes.includes(p)&&(i===0||claim.witness[i-1]<p)))return invalid('minimum witness shape');
  const matrix=probes.map(p=>answers.map(a=>literalFeedback(p,a)));
  const selected=[];
  let checked=0;
  const stop=Symbol('bounded');
  function sufficient(){
    for(let i=0;i<answers.length;i++)for(let j=i+1;j<answers.length;j++){
      let count=0;
      for(const p of selected)if(matrix[p][i]!==matrix[p][j])count++;
      if(count<target)return false;
    }
    return true;
  }
  function visit(start,left){
    if(left===0){
      if(checked>=budget)return stop;
      checked++;
      return sufficient()?selected.map(i=>probes[i]):null;
    }
    for(let i=start;i<=probes.length-left;i++){
      selected.push(i);const r=visit(i+1,left-1);selected.pop();
      if(r!==null)return r;
    }
    return null;
  }
  for(let size=0;size<=claim.size;size++){
    const result=visit(0,size);
    if(result===stop)return {status:'unknown',checked};
    if(result!==null){
      if(size<claim.size)return invalid('smaller robust selection exists');
      return equal(result,claim.witness)?{status:'verified',kind:'minimum',checked}:invalid('canonical witness differs');
    }
  }
  return invalid('no robust witness');
}
