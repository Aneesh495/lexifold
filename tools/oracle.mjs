// Reference scorer: remove matched slots, then consume the first matching
// remaining answer position for each leftover guess slot.
export function oracle(guess, answer) {
  const available = Array.from(answer);
  const feedback = Array.from(guess, (letter, index) => {
    if (letter !== answer[index]) return 0;
    available[index] = null;
    return 2;
  });
  for (let position = 0; position < guess.length; position++) {
    if (feedback[position] === 2) continue;
    const at = available.indexOf(guess[position]);
    if (at >= 0) {
      feedback[position] = 1;
      available[at] = null;
    }
  }
  return feedback.reduce((number, tile, position) => number + tile * 3 ** position, 0);
}

function ruleFor(guess, pattern, mode, word) {
  if (mode === 'open') return true;
  if (mode === 'consistent') return oracle(guess, word) === pattern;
  const found = Array.from(word);
  for (let position = 0; position < guess.length; position++) {
    const mark = Math.floor(pattern / 3 ** position) % 3;
    if (mark === 2 && word[position] !== guess[position]) return false;
    if (mark !== 0) {
      const index = found.indexOf(guess[position]);
      if (index < 0) return false;
      found.splice(index, 1);
    }
  }
  return true;
}

function weightOf(pack, prior) {
  return new Map(pack.answers.map(([word, weight]) => [word, prior === 'uniform' ? 1 : weight]));
}

function buckets(answers, guess, scorer = oracle) {
  const parts = new Map();
  for (const answer of answers) {
    const code = scorer(guess, answer);
    if (!parts.has(code)) parts.set(code, []);
    parts.get(code).push(answer);
  }
  return parts;
}

export function independentTiny(pack, profile) {
  const start = pack.answers.map(([answer]) => answer);
  const weights = weightOf(pack, profile.prior);
  const memo = new Map();
  const terminal = 3 ** profile.length - 1;
  let actions = 0;
  // Enumerate every legal action at each visited state with no cutoff,
  // branch bound, singleton shortcut, ranking or equivalence reduction.
  function evaluate(remaining, answers, legal) {
    const key = JSON.stringify([remaining, answers, legal]);
    if (memo.has(key)) return memo.get(key);
    const total = answers.reduce((sum, answer) => sum + weights.get(answer), 0);
    if (!remaining) return { worst: Infinity, win: 0, cost: total };
    let winner = { win: -1, cost: Infinity, worst: Infinity, minimax: [], success: [] };
    for (const guess of legal) {
      actions++;
      let worst = 1;
      let win = 0;
      let cost = total;
      const parts = buckets(answers, guess);
      for (const [code, group] of parts) {
        if (code === terminal) {
          win += weights.get(guess);
        } else {
          const next = legal.filter(word => ruleFor(guess, code, profile.mode, word));
          const child = evaluate(remaining - 1, group, next);
          worst = Math.max(worst, 1 + child.worst);
          win += child.win;
          cost += child.cost;
        }
      }
      if (worst < winner.worst) {
        winner.worst = worst;
        winner.minimax = [guess];
      } else if (worst === winner.worst) winner.minimax.push(guess);
      if (win > winner.win || (win === winner.win && cost < winner.cost)) {
        winner.win = win;
        winner.cost = cost;
        winner.success = [guess];
      } else if (win === winner.win && cost === winner.cost) winner.success.push(guess);
    }
    memo.set(key, winner);
    return winner;
  }
  const result = evaluate(profile.horizon, start, pack.guesses);
  return { ...result, worst: Number.isFinite(result.worst) ? result.worst : null,
    states: memo.size, actions };
}

export function independentTree(pack, profile, tree, caseId) {
  const terminal = 3 ** profile.length - 1;
  const outcomes = new Map();
  const guessSet = new Set(pack.guesses);
  let visited = 0;
  function walk(node, candidates, history) {
    if (++visited > 200000) throw new Error('tree node budget exceeded');
    const turns = history.length;
    if (node === 'W') {
      if (turns === 0 || candidates.length !== 1 || history.at(-1)[1] !== terminal
          || history.at(-1)[0] !== candidates[0]) throw new Error('wrong win terminal');
    } else if (node === 'L') {
      if (turns !== profile.horizon || history.at(-1)[1] === terminal) throw new Error('wrong failure terminal');
    } else {
      if (turns >= profile.horizon || history.at(-1)?.[1] === terminal) throw new Error('action after terminal');
      if (!node || !guessSet.has(node.g) || !Array.isArray(node.b)
          || history.some(([guess, code]) => !ruleFor(guess, code, profile.mode, node.g))) {
        throw new Error('illegal tree action');
      }
      const expected = buckets(candidates, node.g);
      if (node.b.length !== expected.size) throw new Error('tree partition count differs');
      for (const [code, child] of node.b) {
        if (!expected.has(code)) throw new Error('tree partition feedback differs');
        const group = expected.get(code);
        expected.delete(code);
        walk(child, group, [...history, [node.g, code]]);
      }
      return;
    }
    for (const answer of candidates) {
      if (outcomes.has(answer)) throw new Error('answer appears at multiple leaves');
      outcomes.set(answer, { turns, success: node === 'W' });
    }
  }
  walk(tree, pack.answers.map(([word]) => word), []);
  return pack.answers.map(([answer], index) => {
    if (!outcomes.has(answer)) throw new Error('answer missing from tree');
    return { id: `${caseId}:${index}`, answer, ...outcomes.get(answer) };
  });
}

export function independentRollup(pack, profile, outcomes) {
  const wins = outcomes.filter(entry => entry.success);
  const failIds = outcomes.filter(entry => !entry.success).map(entry => entry.id);
  const histogram = Array.from({ length: profile.horizon }, (_, index) =>
    wins.filter(entry => entry.turns === index + 1).length);
  const scores = pack.answers.map(([, frequency], index) => ({
    ...outcomes[index], frequency, inverse: Math.max(1, Math.round(1000000 / frequency)), uniform: 1,
  }));
  const metrics = {};
  for (const key of ['uniform', 'frequency', 'inverse']) {
    metrics[key] = {
      mass: scores.reduce((sum, row) => sum + row[key], 0),
      win: scores.reduce((sum, row) => sum + (row.success ? row[key] : 0), 0),
      cost: scores.reduce((sum, row) => sum + row[key] * (row.turns + Number(!row.success)), 0),
      successTurns: scores.reduce((sum, row) => sum + (row.success ? row[key] * row.turns : 0), 0),
    };
  }
  return { denominator: pack.answers.length, completed: outcomes.length,
    maxSolved: wins.reduce((max, row) => Math.max(max, row.turns), 0), histogram, failIds, metrics };
}

function refutesThree(pack, parts) {
  let largest = [];
  let lowest = Infinity;
  for (const [code, words] of parts) {
    if (words.length > largest.length || (words.length === largest.length && code < lowest)) {
      largest = words;
      lowest = code;
    }
  }
  if (largest.length <= 1) return false;
  return pack.guesses.every(probe => {
    const outputs = new Set();
    for (const target of largest) {
      const feedback = oracle(probe, target);
      if (outputs.has(feedback)) return true;
      outputs.add(feedback);
    }
    return false;
  });
}

export function independentRoot(pack, profile) {
  const words = pack.answers.map(([word]) => word);
  const frequencies = weightOf(pack, 'frequency');
  const cap = 3 ** pack.length - 1;
  const caps = [0];
  for (let i = 0; i < profile.horizon; i++) caps.push(Math.min(words.length, 1 + cap * caps.at(-1)));
  const result = { worst: { lower: Infinity, witness: null }, uniform: { lower: Infinity, witness: null },
    frequency: { lower: Infinity, witness: null }, openers: pack.guesses.length,
    branchingCap: cap, horizon: profile.horizon, depthThreeRefuted: 0 };
  for (const guess of pack.guesses) {
    const parts = buckets(words, guess);
    const initial = parts.get(cap) ?? [];
    parts.delete(cap);
    const refuted = refutesThree(pack, parts);
    if (refuted) result.depthThreeRefuted++;
    let worst = refuted ? 4 : 1;
    let frequency = initial.reduce((sum, word) => sum + frequencies.get(word), 0);
    let uniform = initial.length;
    for (const branch of parts.values()) {
      let i = 0;
      const weights = branch.map(word => frequencies.get(word)).sort((a, b) => b - a);
      for (const [index, weight] of weights.entries()) {
        while (i < profile.horizon && index >= caps[i]) i++;
        const charge = Math.min(i + 1, profile.horizon + 1);
        uniform += charge;
        frequency += weight * charge;
      }
      const depth = caps.findIndex((capacity) => capacity >= branch.length);
      worst = Math.max(worst, depth < 0 ? Infinity : depth + 1);
    }
    for (const [key, value] of Object.entries({ worst, uniform, frequency })) {
      if (value < result[key].lower) result[key] = { lower: value, witness: guess };
    }
  }
  return result;
}
