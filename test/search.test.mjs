import assert from 'node:assert/strict';
import test from 'node:test';
import { feasibilityPlanner } from '../src/feasibility.mjs';
import { score } from '../src/feedback.mjs';
import { Model } from '../src/model.mjs';
import { defaultProfile, tinyPack, validatePack } from '../src/pack.mjs';
import { inspectRecommendation, rank } from '../src/policy.mjs';
import { minimax, success } from '../src/search.mjs';
import { makeTree } from '../src/tree.mjs';
import { independentTiny, independentTree } from '../tools/oracle.mjs';

test('every objective and tie agrees with a separate exhaustive enumerator', () => {
  for (const mode of ['open', 'hints', 'consistent']) {
    for (const prior of ['uniform', 'frequency']) {
      const pack = tinyPack();
      const profile = { ...defaultProfile, horizon: 3, mode, prior };
      const expected = independentTiny(pack, profile);
      const model = new Model(pack, profile);
      const worst = minimax(model, model.initial());
      const likely = success(model, model.initial());
      assert.equal(worst.value, expected.worst);
      assert.deepEqual(worst.guesses.map(guess => model.guesses[guess]), expected.minimax);
      assert.equal(likely.win, expected.win);
      assert.equal(likely.cost, expected.cost);
      assert.deepEqual(likely.guesses.map(guess => model.guesses[guess]), expected.success);
    }
  }
});

function trap(mode) {
  const pack = validatePack({ version: 1, name: 'Trap fixture', length: 5, locale: 'en-US',
    guesses: ['fight', 'light', 'might', 'moral', 'right'],
    answers: [['light', 2], ['might', 3], ['right', 7]] });
  return new Model(pack, { ...defaultProfile, mode, prior: 'frequency', horizon: 3 });
}

test('a hard-mode hint branch removes the probe that guarantees the horizon', () => {
  const open = trap('open');
  const hints = trap('hints');
  const clue = score('fight', 'right');
  const easyState = open.observe(open.initial(), 'fight', clue);
  const hardState = hints.observe(hints.initial(), 'fight', clue);
  assert.deepEqual([...easyState.candidates], [...hardState.candidates]);
  assert.deepEqual(minimax(open, easyState).guesses.map(id => open.guesses[id]), ['moral']);
  assert.equal(minimax(hints, hardState).value, Infinity);
  assert.throws(() => hints.guessIndex('moral', hardState), /violates/);
});

test('success probability and conditional mean can favor different actions', () => {
  const model = trap('open');
  const state = model.observe(model.initial(), 'fight', score('fight', 'right'));
  const optimum = success(model, state);
  const safer = makeTree(model, state, child => optimum.lookup(child).guesses[0]).tree;
  assert.equal(safer.g, 'moral');
  assert.equal(optimum.win, 12);
  assert.equal(optimum.cost, 24);
  // RIGHT wins now with mass 7. MIGHT wins next with mass 3, leaving mass 2 unsolved.
  assert.ok((7 + 2 * 3) / (7 + 3) < optimum.cost / optimum.win);
  assert.ok(10 < optimum.win);
});

test('two repeated-letter observations make entropy and exact lookahead diverge', () => {
  const model = new Model(tinyPack(), { ...defaultProfile, prior: 'frequency' });
  const state = model.replay(['allee', 'belle'].map(word => ({ word, code: score(word, 'apple') })));
  assert.equal(state.candidates.count, 4);
  assert.equal(model.guesses[rank(model, state)[0].guess], 'angle');
  const result = inspectRecommendation(model, state, { objective: 'success', probe: 'peels' });
  assert.equal(result.word, 'apple');
  assert.equal(result.bounds.cost, 27);
  assert.equal(result.bounds.mass, 15);
  assert.equal(result.bounds.winLower, 15);
  assert.notEqual(result.comparison.indexOf('ANGLE'), -1);
});

test('the verifier detects an illegal move in a structurally sound tree', () => {
  const model = trap('hints');
  const result = success(model, model.initial());
  const { tree } = makeTree(model, model.initial(), state => result.lookup(state).guesses[0]);
  assert.equal(independentTree(model.pack, model.profile, tree, 'trap').length, 3);
  const forged = { ...tree, g: 'slate' };
  assert.throws(() => independentTree(model.pack, model.profile, forged, 'trap'), /illegal tree action/);
});

test('bounded feasibility distinguishes a witness, exhaustion and unresolved work', () => {
  const open = trap('open');
  const hints = trap('hints');
  const clue = score('fight', 'right');
  const easyState = open.observe(open.initial(), 'fight', clue);
  const hardState = hints.observe(hints.initial(), 'fight', clue);
  assert.equal(open.guesses[feasibilityPlanner(open).find(easyState)], 'moral');
  assert.equal(feasibilityPlanner(hints).find(hardState), null);
  assert.equal(feasibilityPlanner(open, { workLimit: 0 }).find(easyState), undefined);
  assert.equal(hints.guesses[feasibilityPlanner(hints).pick(hardState)], 'right');
});

test('two-turn minimax uses the exact singleton criterion without child construction', () => {
  const packs = [tinyPack(), validatePack({version: 1, name: 'Collision sampler', length: 5, locale: 'en-US',
    guesses: ['fight','light','might','moral','right'], answers: [['light',2],['might',3],['right',7]]})];
  for (const pack of packs) for (const mode of ['open', 'hints', 'consistent']) {
    const profile = {...defaultProfile, horizon: 2, mode, prior:'uniform'};
    const expected = independentTiny(pack, profile);
    const model = new Model(pack, profile);
    const state = model.initial();
    let children = 0;
    const original = model.child.bind(model);
    model.child = (...args) => { children++; return original(...args); };
    const actual = minimax(model, state);
    assert.equal(actual.value, expected.worst ?? Infinity);
    assert.deepEqual(actual.guesses.map(g => model.guesses[g]), expected.minimax);
    assert.equal(actual.explored, 1);
    assert.equal(actual.branches, state.legal.count);
    console.log('TWO-TURN MINIMAX child constructions',pack.name,mode,children);
    assert.equal(children, 0, 'remaining one-turn child states need no construction');
    assert.throws(() => minimax(model, state, {workLimit: state.legal.count - 1}), /stopped/);
  }
});
