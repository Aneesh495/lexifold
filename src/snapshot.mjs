import { makeChallenge, openHost } from './host.mjs';
import { Model } from './model.mjs';
import { limits, validatePack, validateProfile } from './pack.mjs';

export const kinds = ['solo', 'manual', 'step', 'race'];

export async function newSession(pack, profile, kind, challenge) {
  if (!kinds.includes(kind)) throw new Error('Unknown session type.');
  const model = new Model(pack, profile);
  let host = null;
  if (kind === 'manual') {
    if (challenge) throw new Error('An observation session cannot have a challenge.');
  } else {
    challenge ??= await makeChallenge(model.pack, model.profile);
    const rules = validateProfile(challenge.rules);
    if (JSON.stringify(rules) !== JSON.stringify(model.profile)) throw new Error('Challenge rules differ.');
    challenge = { ...challenge, rules };
    host = await openHost(model.pack, challenge);
  }
  return { model, kind, challenge, host, state: model.initial(), bot: model.initial(), revealed: false };
}

export function snapshot(session) {
  return structuredClone({ version: 1, type: 'lexifold-snapshot', pack: session.model.pack, profile: session.model.profile,
    kind: session.kind, challenge: session.challenge, history: session.state.history, bot: session.bot.history,
    revealed: session.revealed });
}

export async function restore(record) {
  if (record?.version !== 1 || record.type !== 'lexifold-snapshot' || typeof record.revealed !== 'boolean'
      || !Array.isArray(record.history) || !Array.isArray(record.bot)
      || (record.kind !== 'race' && record.bot.length !== 0)
      || (record.kind !== 'manual' && !record.challenge)) throw new Error('Unsupported snapshot.');
  const session = await newSession(record.pack, record.profile, record.kind, record.challenge);
  session.state = session.model.replay(record.history);
  session.bot = session.model.replay(record.bot);
  session.host?.verify(session.state.history);
  session.host?.verify(session.bot.history);
  if (record.revealed && (!session.host || (!session.state.solved && session.state.remaining > 0))) {
    throw new Error('Reveal state is inconsistent with an unfinished game.');
  }
  session.revealed = record.revealed;
  return session;
}

export function parseImport(text) {
  if (new TextEncoder().encode(text).length > limits.maxImportBytes) throw new Error('File limit is 2 MiB.');
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (data?.type === 'lexifold-snapshot') return restore(data);
  if (data?.type === 'lexifold-challenge' && data.version === 1 && data.challenge?.rules) {
    return newSession(data.pack, validateProfile(data.challenge.rules), 'solo', data.challenge);
  }
  return { pack: validatePack(data) };
}
