import { score } from './feedback.mjs';
import { validateProfile } from './pack.mjs';

const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
export const nonce = () => hex(crypto.getRandomValues(new Uint8Array(16)));

export async function digest(value) {
  const bytes = new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value));
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}

export async function makeChallenge(pack, rules, seed = nonce()) {
  if (typeof seed !== 'string' || !/^[0-9a-f]{32}$/.test(seed)) throw new Error('Invalid challenge seed.');
  const profile = validateProfile(rules);
  const packId = await digest(pack);
  const id = (await digest({ packId, rules: profile, seed })).slice(0, 16);
  return { version: 1, packId, rules: profile, seed, id };
}

export async function openHost(pack, challenge) {
  const canonical = await makeChallenge(pack, challenge.rules, challenge.seed);
  if (challenge.version !== 1 || canonical.id !== challenge.id || canonical.packId !== challenge.packId) {
    throw new Error('Challenge failed its content identity check.');
  }
  const count = pack.answers.length;
  const ceiling = 2 ** 32 - (2 ** 32 % count);
  let draw;
  for (let counter = 0; counter < 32; counter++) {
    const value = await digest(`lexifold:answer:v1:${challenge.id}:${challenge.seed}:${counter}`);
    draw = Number.parseInt(value.slice(0, 8), 16);
    if (draw < ceiling) break;
  }
  if (draw >= ceiling) throw new Error('Challenge seed exhausted its draw budget.');
  const [answer] = pack.answers[draw % count];
  return Object.freeze({
    feedback: word => score(word, answer),
    verify: history => {
      for (const row of history) {
        if (score(row.word, answer) !== row.code) throw new Error('Transcript feedback differs from the challenge.');
      }
    },
    reveal: () => answer,
  });
}
