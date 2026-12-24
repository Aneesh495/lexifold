import {score,decode} from './feedback.mjs';

const alphabet='abcdefghijklmnopqrstuvwxyz';

export function auditFeedbackTransform(words,{letters=alphabet,positions}={}) {
  if (!Array.isArray(words)||words.length<1||words.length>256||
      typeof words[0]!=='string'||words[0].length<3||words[0].length>8) {
    throw new Error('Expected 1–256 bounded probe words');
  }
  const length=words[0].length;
  if (words.some(word=>typeof word!=='string'||word.length!==length||!/^[a-z]+$/.test(word))||
      new Set(words).size!==words.length) throw new Error('Probe words must be unique lowercase strings of one length');
  if (typeof letters!=='string'||letters.length!==26||!/^[a-z]+$/.test(letters)||
      new Set(letters).size!==26) throw new Error('Letter map must be a bijection of the alphabet');
  positions ??= Array.from({length},(_,i)=>i);
  if (!Array.isArray(positions)||positions.length!==length||
      positions.some(i=>!Number.isInteger(i)||i<0||i>=length)||new Set(positions).size!==length) {
    throw new Error('Position map must be a bijection');
  }
  const transform=word=>positions.map(i=>letters[word.charCodeAt(i)-97]).join('');
  const mapped=words.map(transform);
  let mismatches=0,counterexample=null;
  for(let g=0;g<words.length;g++)for(let a=0;a<words.length;a++) {
    const base=decode(score(words[g],words[a]),length);
    const expected=positions.map(i=>base[i]);
    const actual=decode(score(mapped[g],mapped[a]),length);
    if(expected.some((tile,i)=>tile!==actual[i])) {
      mismatches++;
      if(counterexample===null) counterexample={guess:words[g],answer:words[a],
        transformed_guess:mapped[g],transformed_answer:mapped[a],expected,actual};
    }
  }
  return {pairs:words.length**2,mismatches,counterexample,
    scope:'complete ordered feedback matrix for these supplied probe words; not pack equivalence or a general proof'};
}
