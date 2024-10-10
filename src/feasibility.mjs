import { choose, rank } from './policy.mjs';
import { SearchInterrupted, success } from './search.mjs';

function preferredAnswer(model, candidates) {
  let best = -1;
  for (const id of candidates) {
    if (best < 0 || model.weights[id] > model.weights[best]) best = id;
  }
  return model.answerGuess[best];
}

// Returns a witness guess, null for a proof of infeasibility, or undefined
// when the bounded construction did not exhaust its search space.
export function feasibilityPlanner(model, { workLimit = 35000, maxMemo = 60000 } = {}) {
  const memo = new Map();
  function save(key, value) {
    if (memo.size < maxMemo) memo.set(key, value);
    return value;
  }

  function witness(state, meter) {
    const length = state.candidates.count;
    if (!state.remaining) return null;
    if (length <= state.remaining) return preferredAnswer(model, state.candidates);
    if (state.remaining === 1) return null;

    const key = [state.remaining, state.candidates.key(), state.legal.key()].join('/');
    if (memo.has(key)) return memo.get(key);
    if (meter.left < state.legal.count) return undefined;
    meter.left -= state.legal.count;
    const ranked = rank(model, state, 'worst', { all: true, count: state.legal.count });
    let interrupted = false;
    for (const { guess, worst } of ranked) {
      if (worst === length || (state.remaining === 2 && worst > 1)) break;
      if (worst < state.remaining) return save(key, guess);
      if (meter.left-- <= 0) return undefined;
      const difficult = [...model.partition(state.candidates, guess)]
        .filter(([code, ids]) => code !== model.perfect && ids.length >= state.remaining)
        .sort((left, right) => right[1].length - left[1].length);
      let successful = true;
      for (const [code, ids] of difficult) {
        const child = witness(model.child(state, guess, code, ids), meter);
        if (Number.isInteger(child)) continue;
        successful = false;
        interrupted ||= child === undefined;
        break;
      }
      if (successful) return save(key, guess);
    }
    return interrupted ? undefined : save(key, null);
  }

  const find = state => witness(state, { left: workLimit });
  function pick(state) {
    if (state.candidates.count <= 220) {
      const candidate = find(state);
      if (Number.isInteger(candidate)) return candidate;
      // A branch can be globally infeasible while still admitting a better
      // partial solution than a one-step worst-branch heuristic.
      if (state.candidates.count <= 18 && state.legal.count <= 350 && state.remaining <= 5) {
        try {
          return success(model, state, { workLimit: 8000, maxStates: 4000 }).guesses[0];
        } catch (error) {
          if (!(error instanceof SearchInterrupted)) throw error;
        }
      }
    }
    return choose(model, state, 'guarded');
  }
  return { find, pick };
}
