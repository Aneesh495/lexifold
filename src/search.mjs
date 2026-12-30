export const FAILURE_PENALTY = 1;
export const NONE = Infinity;

function check(options, counter) {
  if (counter % 32 === 0 && (performance.now() >= options.deadline || options.signal?.aborted)) {
    throw new SearchInterrupted();
  }
}

export class SearchInterrupted extends Error {
  constructor() {
    super('Exact search stopped at its time or cancellation limit.');
  }
}

function keyOf(state, mode) {
  return `${state.remaining}/${state.candidates.key()}/${mode === 'open' ? '' : state.legal.key()}`;
}

function context(given) {
  return { deadline: Infinity, maxStates: 50000, workLimit: Infinity, ...given, memo: new Map(), explored: 0, branches: 0 };
}

function remember(settings, key, value) {
  if (settings.memo.size < settings.maxStates) settings.memo.set(key, value);
  return value;
}

function timeStep(settings) {
  settings.explored++;
  check(settings, settings.explored);
}

function ordered(model, state) {
  const candidates = [...state.candidates].map(id => model.answerGuess[id]);
  const probes = [...state.legal].filter(guess => !state.candidates.has(model.guessAnswer[guess]));
  return candidates.concat(probes);
}

function forActions(model, state, settings, evaluate) {
  const signatures = new Map();
  for (const guess of ordered(model, state)) {
    if (settings.branches >= settings.workLimit) throw new SearchInterrupted();
    check(settings, settings.branches++);
    const buckets = model.partition(state.candidates, guess);
    // A non-progressing action costs a turn and restricts the legal set.
    // It must still be scored here so tied worst-case openers survive.
    const signature = model.profile.mode === 'open'
      ? `${buckets.get(model.perfect)?.[0] ?? 'p'}|${[...buckets]
        .filter(([code]) => code !== model.perfect).map(([, ids]) => ids.join(',')).sort().join(';')}`
      : null;
    if (signature !== null && signatures.has(signature)) {
      evaluate(guess, buckets, signatures.get(signature), true);
    } else {
      const value = evaluate(guess, buckets);
      if (signature !== null && value !== undefined) signatures.set(signature, value);
    }
  }
}

// Even in a relaxed game, only one feedback branch wins immediately.
export function capacity(depth, branching, limit = Number.MAX_SAFE_INTEGER) {
  let reachable = 0;
  for (let turn = 0; turn < depth; turn++) {
    reachable = Math.min(limit, 1 + branching * reachable);
  }
  return reachable;
}

function branchDepth(count, branching, limit) {
  for (let moves = 1; moves <= limit; moves++) {
    if (capacity(moves, branching, count) >= count) return moves;
  }
  return NONE;
}

export function minimax(model, initial, given = {}) {
  const settings = context(given);
  function recurse(state) {
    if (state.candidates.count === 0 || state.solved) return { value: 0, guesses: [] };
    if (state.remaining < 1) return { value: NONE, guesses: [] };
    if (state.candidates.count === 1) {
      const [answer] = state.candidates;
      return { value: 1, guesses: [model.answerGuess[answer]] };
    }
    if (capacity(state.remaining, model.perfect, state.candidates.count) < state.candidates.count) {
      return { value: NONE, guesses: [...state.legal] };
    }
    const key = keyOf(state, model.profile.mode);
    if (settings.memo.has(key)) return settings.memo.get(key);
    timeStep(settings);
    let best = NONE;
    let guesses = [];
    forActions(model, state, settings, (guess, buckets, cached, equivalent) => {
      let value = equivalent ? cached : 1;
      if (!equivalent) {
        for (const [code, ids] of buckets) {
          if (code === model.perfect) continue;
          const bound = 1 + branchDepth(ids.length, model.perfect, state.remaining - 1);
          if (bound > best) return undefined;
          // A fully observed non-perfect bucket with one turn left is
          // winnable iff it contains exactly one answer. Such an answer
          // is necessarily legal after its own feedback in all modes.
          // These terminal children never enter the memo or branch meter.
          if (state.remaining === 2) {
            value = Math.max(value, ids.length === 1 ? 2 : NONE);
          } else {
            const child = model.child(state, guess, code, ids);
            value = Math.max(value, 1 + recurse(child).value);
          }
          if (value > best) return undefined;
        }
      }
      if (value < best) {
        best = value;
        guesses = [guess];
      } else if (value === best) guesses.push(guess);
      return value;
    });
    guesses.sort((a, b) => a - b);
    return remember(settings, key, { value: best, guesses });
  }
  const result = recurse(initial);
  return { ...result, explored: settings.explored, branches: settings.branches, lookup: recurse };
}

export function prefersSuccess(left, right) {
  return left.win > right.win || (left.win === right.win && left.cost < right.cost);
}

/** Upper bound on the winning mass of a capped feedback bucket.
 * All pack weights are positive safe integers and the entire pack mass is
 * below Number.MAX_SAFE_INTEGER. The order of exact integer additions is
 * therefore immaterial. Keep only the requested largest values when sparse.
 */
export function topMass(model, ids, keep) {
  if (keep >= ids.length) return model.mass(ids);
  if (keep === 0) return 0;
  if (keep === 1) {
    let largest = 0;
    for (const id of ids) largest = Math.max(largest, model.weights[id]);
    return largest;
  }
  // Sorting is simpler for short or dense selections.
  if (ids.length < 64 || keep * 4 >= ids.length) {
    return [...ids].sort((a, b) => model.weights[b] - model.weights[a])
      .slice(0, keep).reduce((sum, id) => sum + model.weights[id], 0);
  }
  // Detect a monotone prefix in pack order. A sorted prefix needs no heap
  // updates: its largest weights form one endpoint window. Once order breaks,
  // seed the heap with that exact window and process the remaining rows once.
  let direction = 0, end = 1;
  let previous = model.weights[ids[0]];
  for (; end < ids.length; end++) {
    const value = model.weights[ids[end]];
    const step = value > previous ? 1 : value < previous ? -1 : 0;
    if (step && direction && step !== direction) break;
    if (step) direction = step;
    previous = value;
  }
  if (end === ids.length) {
    const start = direction > 0 ? end - keep : 0;
    let sum = 0;
    for (let i = start; i < start + keep; i++) sum += model.weights[ids[i]];
    return sum;
  }
  const heap = [];
  let start = 0;
  if (end >= keep) {
    // Both endpoint traversals are nondecreasing, hence already a min-heap.
    if (direction > 0) for (let i = end - keep; i < end; i++) heap.push(model.weights[ids[i]]);
    else for (let i = keep - 1; i >= 0; i--) heap.push(model.weights[ids[i]]);
    start = end;
  }
  for (let index = start; index < ids.length; index++) {
    const value = model.weights[ids[index]];
    if (heap.length < keep) {
      let i = heap.length;
      heap.push(value);
      while (i > 0) {
        const parent = (i - 1) >>> 1;
        if (heap[parent] <= heap[i]) break;
        [heap[parent], heap[i]] = [heap[i], heap[parent]];
        i = parent;
      }
    } else if (value > heap[0]) {
      heap[0] = value;
      let i = 0;
      while (2 * i + 1 < heap.length) {
        let child = 2 * i + 1;
        if (child + 1 < heap.length && heap[child + 1] < heap[child]) child++;
        if (heap[i] <= heap[child]) break;
        [heap[i], heap[child]] = [heap[child], heap[i]];
        i = child;
      }
    }
  }
  return heap.reduce((sum, value) => sum + value, 0);
}

export function success(model, initial, given = {}) {
  const settings = context(given);
  function recurse(state) {
    const total = model.mass(state.candidates);
    if (!total || state.solved) return { win: total, cost: 0, guesses: [] };
    if (state.remaining < 1) return { win: 0, cost: FAILURE_PENALTY * total, guesses: [] };
    if (state.candidates.count === 1) {
      const [answer] = state.candidates;
      return { win: total, cost: total, guesses: [model.answerGuess[answer]] };
    }
    const key = keyOf(state, model.profile.mode);
    if (settings.memo.has(key)) return settings.memo.get(key);
    timeStep(settings);
    let best = { win: -1, cost: Infinity, guesses: [] };
    if (state.remaining === 1) {
      // No non-perfect feedback branch has any future action. A legal guess
      // wins precisely its own surviving answer weight, and every lost unit
      // pays the same terminal penalty. Avoid constructing feedback partitions.
      // Preserve ordered action traversal and exact branch-budget accounting.
      for (const guess of ordered(model, state)) {
        if (settings.branches >= settings.workLimit) throw new SearchInterrupted();
        check(settings, settings.branches++);
        const answer = model.guessAnswer[guess];
        const win = state.candidates.has(answer) ? model.weights[answer] : 0;
        const value = { win, cost: total + FAILURE_PENALTY * (total - win) };
        if (prefersSuccess(value, best)) best = { ...value, guesses: [guess] };
        else if (value.win === best.win && value.cost === best.cost) best.guesses.push(guess);
      }
      best.guesses.sort((a, b) => a - b);
      return remember(settings, key, best);
    }
    forActions(model, state, settings, (guess, buckets, cached, equivalent) => {
      let value = cached;
      if (!equivalent) {
        const possible = [...buckets].map(([code, ids]) => code === model.perfect ? model.mass(ids)
          : topMass(model, ids, capacity(state.remaining - 1, model.perfect, ids.length)));
        const optimisticWin = possible.reduce((sum, item) => sum + item, 0);
        if (optimisticWin < best.win) return undefined;
        value = { win: 0, cost: total };
        let unresolved = optimisticWin;
        for (const [index, [code, ids]] of [...buckets].entries()) {
          unresolved -= possible[index];
          if (code === model.perfect) value.win += model.mass(ids);
          else {
            const result = recurse(model.child(state, guess, code, ids));
            value.win += result.win;
            value.cost += result.cost;
          }
          const possibleWin = value.win + unresolved;
          if (possibleWin < best.win || (possibleWin === best.win && value.cost > best.cost)) return undefined;
        }
      }
      if (prefersSuccess(value, best)) best = { ...value, guesses: [guess] };
      else if (value.win === best.win && value.cost === best.cost) best.guesses.push(guess);
      return value;
    });
    best.guesses.sort((a, b) => a - b);
    return remember(settings, key, best);
  }
  const result = recurse(initial);
  return { ...result, explored: settings.explored, branches: settings.branches, lookup: recurse };
}

