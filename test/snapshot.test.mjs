import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultProfile, tinyPack } from '../src/pack.mjs';
import { makeChallenge } from '../src/host.mjs';
import { newSession, parseImport, restore, snapshot } from '../src/snapshot.mjs';

test('solo and race get the same feedback on identical challenge IDs', async () => {
  const pack = tinyPack();
  const challenge = await makeChallenge(pack, defaultProfile, '00'.repeat(16));
  const solo = await newSession(pack, defaultProfile, 'solo', challenge);
  const race = await newSession(pack, defaultProfile, 'race', challenge);
  assert.equal(solo.challenge.id, race.challenge.id);
  assert.equal(solo.host.feedback('allee'), race.host.feedback('allee'));
  race.bot = race.model.observe(race.bot, 'allee', race.host.feedback('allee'));
  const reloaded = await restore(snapshot(race));
  assert.equal(reloaded.state.history.length, 0);
  assert.equal(reloaded.bot.history.length, 1);
});

test('forged, oversized, and version-mismatched imports are rejected', async () => {
  const game = await newSession(tinyPack(), defaultProfile, 'solo');
  const save = snapshot(game);
  const wrong = { ...save, revealed: true };
  await assert.rejects(restore(wrong), /unfinished/);
  await assert.rejects(restore({ ...save, version: 2 }), /Unsupported/);
  assert.throws(() => parseImport('x'.repeat(2100000)), /limit/);
  assert.throws(() => parseImport('{"version":1,'), /valid JSON/);
});

test('editing an exported snapshot cannot mutate the live session', async () => {
  const session = await newSession(tinyPack(), defaultProfile, 'solo');
  session.state = session.model.observe(session.state, 'allee', session.host.feedback('allee'));
  const before = JSON.stringify(snapshot(session));
  const exported = snapshot(session);
  exported.history[0].word = 'other';
  exported.history.push({word:'other', code:0});
  exported.challenge.rules.horizon = 99;
  exported.pack.guesses.pop();
  assert.equal(JSON.stringify(snapshot(session)), before);
});
