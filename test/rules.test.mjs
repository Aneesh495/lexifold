import test from 'node:test';
import assert from 'node:assert/strict';
import { decode, perfect, score, Scores } from '../src/feedback.mjs';
import { Model, preservesHints, revealedHints } from '../src/model.mjs';
import { defaultProfile, tinyPack } from '../src/pack.mjs';
import { makeChallenge, openHost } from '../src/host.mjs';

test('exact copies are consumed first and misplaced copies are allocated left to right', () => {
  assert.deepEqual(decode(score('allee', 'apple'), 5), [2, 1, 0, 0, 2]);
  assert.deepEqual(decode(score('peels', 'apple'), 5), [1, 1, 0, 2, 0]);
  const matrix = new Scores(['allee', 'peels'], ['apple', 'plate'], 5, { bytes: 256 });
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    assert.equal(matrix.get(i, j), score(['allee', 'peels'][i], ['apple', 'plate'][j]));
  }
});

test('clue consistency and revealed-hints legality are different under duplicates', () => {
  const guess = 'allee';
  const code = score(guess, 'apple');
  assert.ok(preservesHints('allee', revealedHints(guess, code)));
  assert.notEqual(score(guess, 'allee'), code);
  for (const mode of ['hints', 'consistent']) {
    const model = new Model(tinyPack(), { ...defaultProfile, mode });
    const state = model.observe(model.initial(), guess, code);
    assert.equal(state.legal.has(model.guessId.get(guess)), mode === 'hints');
  }
});

test('impossible feedback is atomic and reports conflicting turns', () => {
  const model = new Model(tinyPack(), defaultProfile);
  const start = model.initial();
  assert.throws(() => model.observe(start, 'allee', perfect(5)), error => {
    assert.deepEqual(error.conflict.turns, [0]);
    return error.conflict.nearest.length > 0;
  });
  assert.throws(() => model.observe(start, 'ally', 0), /5 English letters/);
  assert.throws(() => new Model(tinyPack(), { ...defaultProfile, locale: 'en-GB' }), /locale/);
  const first = model.observe(start, 'allee', score('allee', 'apple'));
  assert.throws(() => model.observe(first, 'allee', score('allee', 'eagle')), error => {
    assert.deepEqual(error.conflict.turns, [0, 1]);
    return true;
  });
  assert.equal(first.history.length, 1);
});

test('the game host detects a plausible but forged transcript', async () => {
  const pack = tinyPack();
  const challenge = await makeChallenge(pack, defaultProfile, '0123456789abcdef0123456789abcdef');
  const host = await openHost(pack, challenge);
  const code = host.feedback('allee');
  const valid = [{ word: 'allee', code }];
  const model = new Model(pack, defaultProfile);
  assert.ok(model.replay(valid).candidates.count > 0);
  host.verify(valid);
  const alternative = model.answerWords.map(word => score('allee', word)).find(value => value !== code);
  assert.ok(model.replay([{ word: 'allee', code: alternative }]).candidates.count > 0);
  assert.throws(() => host.verify([{ word: 'allee', code: alternative }]), /challenge/);
  await assert.rejects(openHost(pack, { ...challenge, id: 'forged' }), /identity/);
});

test('score cache rejects nonfinite budgets and out-of-range record indices', () => {
  for (const bytes of [NaN, Infinity, -1, 0.5, '256']) {
    assert.throws(() => new Scores(['allee'], ['apple'], 5, {bytes}), /cache byte budget/i);
  }
  for (const bytes of [0, 256]) {
    const matrix = new Scores(['allee', 'peels'], ['apple', 'plate'], 5, {bytes});
    for (const invalid of [-1, 2, 0.5, NaN, Infinity, '0']) {
      assert.throws(() => matrix.get(invalid, 0), RangeError);
      assert.throws(() => matrix.get(0, invalid), RangeError);
      assert.throws(() => matrix.row(invalid), RangeError);
    }
    assert.equal(matrix.get(0, 0),score('allee','apple'));
    assert.deepEqual([...matrix.row(1)],[score('peels','apple'),score('peels','plate')]);
    assert(matrix.cache.size <= (bytes ? 1 : 0));
  }
});
