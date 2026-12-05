import { choose } from './policy.mjs';
import { feasibilityPlanner } from './feasibility.mjs';
import { capacity, FAILURE_PENALTY } from './search.mjs';

export function makeTree(model, initial, decide, { maxNodes = 200000 } = {}) {
  const latency = [];
  let visited = 0;
  function descend(state) {
    if (++visited > maxNodes) throw new Error('Policy tree exceeded its node budget.');
    if (state.solved) return 'W';
    if (!state.remaining) return 'L';
    const start = performance.now();
    const guess = decide(state);
    latency.push(performance.now() - start);
    const groups = [...model.partition(state.candidates, guess)].sort(([a], [b]) => a - b);
    return { g: model.guesses[guess],
      b: groups.map(([code, ids]) => [code, descend(model.child(state, guess, code, ids))]) };
  }
  return { tree: descend(initial), latency, nodes: visited };
}

function compareOpeners(a, b) {
  return a.failures - b.failures || b.win - a.win || a.cost - b.cost
    || (a.word < b.word ? -1 : Number(a.word > b.word));
}

export function benchmarkTree(model, policy, openers) {
  const initial = model.initial();
  if (policy !== 'feasible') return makeTree(model, initial, state => choose(model, state, policy));
  const planner = feasibilityPlanner(model, { workLimit: 65000 });
  const trials = [];
  let best;
  for (const word of openers) {
    const started = performance.now();
    const guess = model.guessIndex(word, initial);
    const run = makeTree(model, initial, state => state === initial ? guess : planner.pick(state));
    const outcomes = policyReplay(model, run.tree, 'trial');
    const scores = rollup(model, outcomes);
    const trial = { word, failures: scores.failIds.length, win: scores.metrics[model.profile.prior].win,
      cost: scores.metrics[model.profile.prior].cost, elapsedMs: performance.now() - started };
    if (!best || compareOpeners(trial, best.trial) < 0) best = { run, trial };
    trials.push({ ...trial, tree: run.tree });
  }
  return { ...best.run, openingTrials: trials.map(trial => trial.word === best.trial.word
    ? { ...trial, tree: null } : trial) };
}

function twoMoveRefutation(model, groups) {
  const largest = [...groups].filter(([code]) => code !== model.perfect)
    .sort(([leftCode, left], [rightCode, right]) => right.length - left.length || leftCode - rightCode)[0];
  if (!largest || largest[1].length <= 1) return false;
  const seen = new Uint16Array(model.perfect + 1);
  for (let guess = 0; guess < model.guesses.length; guess++) {
    seen.fill(0);
    let collision = false;
    for (const id of largest[1]) {
      const code = model.scores.kernel(guess, id);
      if (++seen[code] > 1) {
        collision = true;
        break;
      }
    }
    if (!collision) return false;
  }
  return true;
}

export function rootCertificate(model) {
  const caps = Array.from({ length: model.profile.horizon + 1 }, (_, depth) =>
    capacity(depth, model.perfect, model.answerWords.length));
  const bounds = { worst: { lower: Infinity, witness: null }, uniform: { lower: Infinity, witness: null },
    frequency: { lower: Infinity, witness: null }, openers: model.guesses.length,
    branchingCap: model.perfect, horizon: model.profile.horizon, depthThreeRefuted: 0 };
  const candidates = model.allAnswers;
  for (const [guess, word] of model.guesses.entries()) {
    const groups = model.partition(candidates, guess, true);
    const refuted = twoMoveRefutation(model, groups);
    if (refuted) bounds.depthThreeRefuted++;
    let worst = refuted ? 4 : 1;
    let uniform = candidates.count;
    let frequency = model.mass(candidates, model.frequencies);
    for (const [code, ids] of groups) {
      if (code === model.perfect) continue;
      const need = caps.findIndex(cap => cap >= ids.length);
      worst = Math.max(worst, need < 0 ? Infinity : need + 1);
      const order = [...ids].sort((a, b) => model.frequencies[b] - model.frequencies[a]);
      let depth = 1;
      for (const [offset, id] of order.entries()) {
        while (depth < caps.length && offset >= caps[depth]) depth++;
        const charge = Math.min(1 + depth, model.profile.horizon + FAILURE_PENALTY) - 1;
        uniform += charge;
        frequency += charge * model.frequencies[id];
      }
    }
    for (const [key, value] of Object.entries({ worst, uniform, frequency })) {
      if (value < bounds[key].lower) bounds[key] = { lower: value, witness: word };
    }
  }
  return bounds;
}

export function policyReplay(model, tree, caseId) {
  const outcomes = [];
  for (const [id, answer] of model.answerWords.entries()) {
    let branch = tree;
    let turns = 0;
    while (typeof branch !== 'string') {
      const code = model.scores.kernel(model.guessId.get(branch.g), id);
      branch = branch.b.find(([pattern]) => pattern === code)?.[1];
      if (branch === undefined) throw new Error('Generated tree is missing a branch.');
      turns++;
    }
    outcomes.push({ id: `${caseId}:${id}`, answer, turns, success: branch === 'W' });
  }
  return outcomes;
}

export function rollup(model, outcomes) {
  const evaluations = {
    uniform: model.weights.map(() => 1),
    frequency: model.frequencies,
    inverse: model.frequencies.map(weight => Math.max(1, Math.round(1000000 / weight))),
  };
  const histogram = Array(model.profile.horizon).fill(0);
  const failIds = [];
  let maxSolved = 0;
  for (const outcome of outcomes) {
    if (!outcome.success) failIds.push(outcome.id);
    else {
      histogram[outcome.turns - 1]++;
      maxSolved = Math.max(maxSolved, outcome.turns);
    }
  }
  const metrics = {};
  for (const [name, weights] of Object.entries(evaluations)) {
    let mass = 0;
    let win = 0;
    let cost = 0;
    let successTurns = 0;
    for (const [index, outcome] of outcomes.entries()) {
      const weight = weights[index];
      mass += weight;
      cost += weight * (outcome.turns + (outcome.success ? 0 : FAILURE_PENALTY));
      if (outcome.success) {
        win += weight;
        successTurns += weight * outcome.turns;
      }
    }
    metrics[name] = { mass, win, cost, successTurns };
  }
  return { denominator: outcomes.length, completed: outcomes.length, maxSolved, histogram, failIds, metrics };
}
