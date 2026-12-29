import { FAILURE_PENALTY, minimax, success, SearchInterrupted } from './search.mjs';

export const policyIds = ['frequency', 'entropy', 'greedy', 'worst', 'rollout', 'posterior', 'guarded'];
export const policyLabels = {
  frequency: 'Word frequency', entropy: 'Maximum entropy', greedy: 'Greedy partitions',
  worst: 'Smallest worst branch', rollout: 'Two-step rollout', posterior: 'Horizon-aware posterior',
  guarded: 'Horizon guard',
};
export const POLICY_VERSION = 1;

function optimizeFrequency(model, ids) {
  let best = ids[0];
  for (const id of ids) if (model.frequencies[id] > model.frequencies[best]) best = id;
  return model.answerGuess[best];
}

export function listProbes(model) {
  if (model.probeOrder) return model.probeOrder;
  const frequency = new Map();
  for (const answer of model.answerWords) {
    for (const char of new Set(answer)) frequency.set(char, (frequency.get(char) ?? 0) + 1);
  }
  const value = word => [...new Set(word)].reduce((sum, char) => sum + (frequency.get(char) ?? 0), 0);
  return model.probeOrder = model.guesses.map((word, id) => [id, value(word)])
    .sort(([a, left], [b, right]) => right - left || a - b).map(([id]) => id);
}

function actionPool(model, state, ids, all, probeLimit) {
  if (all || state.legal.count <= probeLimit) return [...state.legal];
  const chosen = new Set(ids.map(id => model.answerGuess[id]));
  if (probeLimit <= 0) return [...chosen];
  let added = 0;
  for (const probe of listProbes(model)) {
    if (state.legal.has(probe) && !chosen.has(probe)) {
      chosen.add(probe);
      if (++added >= probeLimit) break;
    }
  }
  return [...chosen];
}

function metrics(model, state, ids, actions, deadline, consume) {
  const counts = new Uint16Array(model.perfect + 1);
  const masses = new Float64Array(model.perfect + 1);
  const active = new Uint16Array(ids.length);
  const row = ids.length > 480 ? new model.scores.ArrayType(model.answerWords.length) : null;
  const mass = model.mass(ids);
  const logMass = Math.log2(mass);
  for (let index = 0; index < actions.length; index++) {
    if (index % 32 === 0 && performance.now() >= deadline) throw new SearchInterrupted();
    const guess = actions[index];
    if (row) {
      if (2 * ids.length >= model.answerWords.length) model.scores.row(guess, row);
      else model.scores.selected(guess, ids, row);
    }
    let used = 0;
    for (const id of ids) {
      const code = row ? row[id] : model.scores.kernel(guess, id);
      if (counts[code] === 0) active[used++] = code;
      counts[code]++;
      masses[code] += model.weights[id];
    }
    let entropy = 0;
    let residual = 0;
    let worst = 0;
    let largestMass = 0;
    for (let i = 0; i < used; i++) {
      const code = active[i];
      const weight = masses[code];
      entropy += weight * Math.log2(weight);
      if (code !== model.perfect) {
        residual += weight * counts[code];
        worst = Math.max(worst, counts[code]);
        largestMass = Math.max(largestMass, weight);
      }
      masses[code] = 0;
      counts[code] = 0;
    }
    const answer = model.guessAnswer[guess];
    const immediate = state.candidates.has(answer) ? model.weights[answer] : 0;
    consume({ guess, bits: logMass - entropy / mass, mean: residual / mass, worst, immediate,
      branches: used, largestMass });
  }
}

const cmp = {
  entropy: (a, b) => b.bits - a.bits || b.immediate - a.immediate || a.mean - b.mean,
  greedy: (a, b) => a.mean - b.mean || a.worst - b.worst || b.immediate - a.immediate,
  worst: (a, b) => a.worst - b.worst || a.mean - b.mean || b.immediate - a.immediate,
  posterior: (a, b) => a.worst - b.worst || a.mean - b.mean || b.immediate - a.immediate,
  rollout: (a, b) => a.mean - b.mean || b.bits - a.bits || a.worst - b.worst,
};

export function rank(model, state, policy = 'entropy', options = {}) {
  const { all = false, probeLimit = state.candidates.count > 120 ? 450 : 128,
    deadline = Infinity, count = 8 } = options;
  const ids = [...state.candidates];
  const actions = actionPool(model, state, ids, all, probeLimit);
  const entries = [];
  const compare = (a, b) => (state.remaining === 1 ? b.immediate - a.immediate : 0)
    || cmp[policy](a, b) || a.guess - b.guess;
  if (count >= actions.length) {
    metrics(model, state, ids, actions, deadline, entry => entries.push(entry));
    return entries.sort(compare);
  }
  metrics(model, state, ids, actions, deadline, entry => {
    if (entries.length < count || compare(entry, entries.at(-1)) < 0) {
      entries.push(entry);
      entries.sort(compare);
      if (entries.length > count) entries.pop();
    }
  });
  return entries;
}

function rolloutScore(model, state, guess, deadline) {
  const groups = model.partition(state.candidates, guess);
  let secure = 0;
  let residue = 0;
  let largest = 0;
  for (const [code, ids] of groups) {
    if (code === model.perfect) {
      secure += model.mass(ids);
    } else if (ids.length === 1) {
      secure += model.weights[ids[0]];
    } else if (state.remaining === 2) {
      const best = ids.reduce((max, id) => Math.max(max, model.weights[id]), 0);
      secure += best;
      residue += model.mass(ids) - best;
      largest = Math.max(largest, ids.length - 1);
    } else {
      const child = model.child(state, guess, code, ids);
      const [next] = rank(model, child, 'greedy', { probeLimit: 36, count: 1, deadline });
      secure += next.immediate;
      residue += next.mean * model.mass(ids);
      largest = Math.max(largest, next.worst);
    }
  }
  return { guess, secure, residue, largest };
}

export function choose(model, state, policy, options = {}) {
  if (state.solved || !state.remaining || !state.candidates.count) throw new Error('There is no next move.');
  const ids = [...state.candidates];
  if (policy === 'frequency' || (ids.length === 1)) return optimizeFrequency(model, ids);
  const { deadline = Infinity } = options;
  if (state.remaining === 1) {
    return model.answerGuess[ids.reduce((a, b) => model.weights[b] > model.weights[a] ? b : a)];
  }
  const settings = { all: ids.length === model.answerWords.length, ...options };
  if (policy === 'guarded' && state.remaining > 2) {
    if (ids.length <= 24) return rank(model, state, 'worst', { ...settings, all: true, count: 1 })[0].guess;
    return choose(model, state, 'posterior', settings);
  }
  if ((policy === 'posterior' || policy === 'guarded') && state.remaining === 2) {
    const actions = actionPool(model, state, ids, policy === 'guarded' || settings.all, settings.probeLimit ?? 180);
    let best = { guess: Infinity, secure: -1, residue: Infinity, immediate: -1 };
    for (const [index, guess] of actions.entries()) {
      if (index % 32 === 0 && performance.now() >= deadline) throw new SearchInterrupted();
      const result = rolloutScore(model, state, guess, deadline);
      const answer = model.guessAnswer[guess];
      const immediate = state.candidates.has(answer) ? model.weights[answer] : 0;
      if (result.secure > best.secure || (result.secure === best.secure
          && (immediate > best.immediate || (immediate === best.immediate && guess < best.guess)))) {
        best = { ...result, immediate };
      }
    }
    return best.guess;
  }
  const ranked = rank(model, state, policy, settings);
  if (policy === 'rollout' || (policy === 'posterior' && ids.length <= 120 && ids.length > 3)) {
    const lookahead = ranked.slice(0, policy === 'rollout' ? 5 : 7)
      .map(item => rolloutScore(model, state, item.guess, deadline));
    lookahead.sort((a, b) => state.remaining === 2 ? b.secure - a.secure || a.guess - b.guess
      : (policy === 'posterior' ? a.largest - b.largest : 0)
        || a.residue - b.residue || b.secure - a.secure || a.guess - b.guess);
    return lookahead[0].guess;
  }
  return ranked[0].guess;
}

export function describe(model, state, guess) {
  const mass = model.mass(state.candidates);
  const branches = [...model.partition(state.candidates, guess)]
    .map(([code, ids]) => ({ code, count: ids.length, mass: model.mass(ids) / mass }));
  return { word: model.guesses[guess], branches,
    bits: -branches.reduce((sum, branch) => sum + branch.mass * Math.log2(branch.mass), 0),
    worst: Math.max(0, ...branches.filter(branch => branch.code !== model.perfect).map(branch => branch.count)) };
}

export function immediateBound(model, state, guess) {
  // Lower bound by following this opener and the highest-weight answer per first branch.
  let wins = 0;
  for (const [code, ids] of model.partition(state.candidates, guess)) {
    if (code === model.perfect) wins += model.mass(ids);
    else if (state.remaining > 1) wins += ids.reduce((best, id) => Math.max(best, model.weights[id]), 0);
  }
  return wins;
}

export function inspectRecommendation(model, state, { objective, probe, budget = 650, onProgress = () => {} }) {
  const deadline = performance.now() + Math.min(2000, Math.max(25, budget));
  const total = model.mass(state.candidates);
  const starter = choose(model, state, 'frequency');
  const fallback = guess => {
    let completeBy = null;
    if (state.candidates.count <= state.remaining) completeBy = state.candidates.count;
    else if (state.remaining >= 2 && describe(model, state, guess).worst <= 1) completeBy = 2;
    return { objective, winLower: immediateBound(model, state, guess), winUpper: total, mass: total,
      worstLower: state.candidates.count === 1 ? 1 : 2, worstUpper: completeBy,
      costLower: total, costUpper: (state.remaining + FAILURE_PENALTY) * total, exact: false };
  };
  const describeWithBounds = (guess, bounds, status, alternatives, entropyWord, ties) => {
    const result = describe(model, state, guess);
    let comparison = entropyWord && entropyWord !== result.word
      ? `Entropy prefers ${entropyWord.toUpperCase()}. It scores one feedback split. Lookahead also values the turns needed after each outcome.` : '';
    if (probe) {
      const shown = describe(model, state, model.guessId.get(probe));
      comparison += ` Observed ${probe.toUpperCase()}: ${shown.bits.toFixed(2)} bits, worst branch ${shown.worst}.`;
    }
    if (bounds.exact && ties?.length > 1) comparison += ` ${ties.length} equally optimal openers.`;
    if (bounds.cost !== undefined) comparison += ` Exact charged mean ${bounds.cost}/${bounds.mass}.`;
    const boundsText = objective === 'minimax'
      ? `Best achievable worst case: ${bounds.worstLower} to ${bounds.worstUpper ?? 'uncertified'}.`
      : `Success bounds: ${(100 * bounds.winLower / total).toFixed(1)}% to ${(100 * bounds.winUpper / total).toFixed(1)}%.`;
    return { ...result, status, bounds, boundsText, comparison, alternatives, ties };
  };
  onProgress(describeWithBounds(starter, fallback(starter), 'Searching…', []));
  let guess = starter;
  let alternatives = [];
  let entropyWord;
  try {
    const ranked = rank(model, state, 'entropy', { deadline, count: 4 });
    alternatives = ranked.map(entry => ({ word: model.guesses[entry.guess], bits: entry.bits }));
    entropyWord = alternatives[0].word;
    guess = choose(model, state, objective === 'minimax' ? 'worst' : 'guarded', { deadline, all: false });
    if (state.candidates.count <= 18 && state.legal.count <= 3000) {
      const solver = objective === 'minimax' ? minimax : success;
      const result = solver(model, state, { deadline, maxStates: 4500 });
      const ties = result.guesses.map(id => model.guesses[id]);
      if (objective === 'minimax') {
        if (!Number.isFinite(result.value)) return describeWithBounds(guess, {
          ...fallback(guess), worstLower: state.remaining + 1, worstUpper: null, exact: true,
        }, 'Proved infeasible in the remaining turns', alternatives, entropyWord, ties);
        const picked = result.guesses[0];
        return describeWithBounds(picked, { ...fallback(picked), worstLower: result.value,
          worstUpper: result.value, exact: true }, 'Exact minimax result', alternatives, entropyWord, ties);
      }
      return describeWithBounds(result.guesses[0], { ...fallback(result.guesses[0]), winLower: result.win,
        winUpper: result.win, cost: result.cost, exact: true }, 'Exact success result', alternatives, entropyWord, ties);
    }
  } catch (error) {
    if (!(error instanceof SearchInterrupted)) throw error;
    return describeWithBounds(guess, fallback(guess), 'Time limit reached · bounded recommendation', alternatives, entropyWord);
  }
  return describeWithBounds(guess, fallback(guess), 'Heuristic · bounded recommendation', alternatives, entropyWord);
}

