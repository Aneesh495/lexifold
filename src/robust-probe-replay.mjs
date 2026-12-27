// Replay a certified fixed local fictional puzzle design, not an adaptive
// game solver. Only declared probes and at most the certified number of
// missing observation rows are accepted.
import {score, perfect} from './feedback.mjs';
import {verifyRobustProbeCertificate} from './robust-probe-certificate.mjs';

export function replayRobustProbeCertificate(certificate, observations, options={}) {
  const verified=verifyRobustProbeCertificate(certificate,options);
  if(verified.status!=='verified')return verified;
  if(verified.kind!=='minimum')return {status:'invalid',reason:'No identifying collection'};
  const {input,claim,erased}=certificate;
  if(!Array.isArray(observations)||observations.length>claim.witness.length)
    return {status:'invalid',reason:'Invalid observation rows'};
  const rows=new Map();
  const length=input.answers[0].length;
  for(const row of observations){
    if(!Array.isArray(row)||row.length!==2||!claim.witness.includes(row[0])||
       rows.has(row[0])||!Number.isInteger(row[1])||row[1]<0||row[1]>perfect(length))
      return {status:'invalid',reason:'Invalid or repeated observation'};
    rows.set(row[0],row[1]);
  }
  const missing=claim.witness.filter(p=>!rows.has(p));
  if(missing.length>erased)return {status:'unknown',reason:'erasure tolerance exceeded',missing,allowed:erased};
  const candidates=input.answers.filter(answer=>
    [...rows].every(([probe,code])=>score(probe,answer)===code));
  if(candidates.length===0)return {status:'contradiction',missing,checked:verified.checked};
  if(candidates.length!==1)throw new Error('Verified robust design failed its uniqueness invariant');
  return {status:'unique',answer:candidates[0],missing,checked:verified.checked};
}
