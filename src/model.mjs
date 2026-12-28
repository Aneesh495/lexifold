import { decode, perfect, score, Scores } from './feedback.mjs';
import { Mask } from './mask.mjs';
import { cleanGuess, validatePack, validateProfile } from './pack.mjs';

export function revealedHints(word, code) {
  const tiles = decode(code, word.length);
  const greens = [];
  const minimum = new Map();
  for (const [index, tile] of tiles.entries()) {
    if (tile === 2) greens.push([index, word[index]]);
    if (tile > 0) minimum.set(word[index], (minimum.get(word[index]) ?? 0) + 1);
  }
  return { greens, minimum };
}

export function preservesHints(guess, { greens, minimum }) {
  for (const [index, letter] of greens) if (guess[index] !== letter) return false;
  for (const [letter, required] of minimum) {
    let count = 0;
    for (const character of guess) if (character === letter) count++;
    if (count < required) return false;
  }
  return true;
}

export class Model {
  constructor(pack, profile, cache) {
    this.pack = validatePack(pack);
    this.profile = validateProfile(profile);
    if (pack.locale !== profile.locale || pack.length !== profile.length) {
      throw new Error('The pack locale and word length must match the session.');
    }
    this.guesses = this.pack.guesses;
    this.answerWords = this.pack.answers.map(([word]) => word);
    this.frequencies = this.pack.answers.map(([, weight]) => weight);
    this.weights = profile.prior === 'uniform' ? this.frequencies.map(() => 1) : this.frequencies;
    this.guessId = new Map(this.guesses.map((word, index) => [word, index]));
    this.answerId = new Map(this.answerWords.map((word, index) => [word, index]));
    this.answerGuess = this.answerWords.map(word => this.guessId.get(word));
    this.guessAnswer = this.guesses.map(word => this.answerId.get(word) ?? -1);
    this.perfect = perfect(pack.length);
    this.scores = new Scores(this.guesses, this.answerWords, pack.length, cache);
    this.allGuesses = Mask.full(this.guesses.length);
    this.allAnswers = Mask.full(this.answerWords.length);
  }

  initial() {
    return { candidates: this.allAnswers, legal: this.allGuesses, remaining: this.profile.horizon,
      solved: false, history: [] };
  }

  mass(candidates, weights = this.weights) {
    let total = 0;
    for (const id of candidates) total += weights[id];
    return total;
  }

  guessIndex(value, state) {
    const word = cleanGuess(value, this.profile.length);
    const guess = this.guessId.get(word);
    if (guess === undefined) throw new Error('This word is missing from the current pack.');
    if (!state.legal.has(guess)) throw new Error('This guess violates earlier clues under the selected rule.');
    return guess;
  }

  legalAfter(legal, guess, code) {
    const word = this.guesses[guess];
    if (this.profile.mode === 'open') return legal;
    if (this.profile.mode === 'hints') {
      const hints = revealedHints(word, code);
      return legal.filter(index => preservesHints(this.guesses[index], hints));
    }
    return legal.filter(index => score(word, this.guesses[index]) === code);
  }

  child(state, guess, code, ids) {
    const candidates = Mask.from(this.answerWords.length, ids);
    const legal = this.legalAfter(state.legal, guess, code);
    return { candidates, legal, remaining: state.remaining - 1, solved: code === this.perfect };
  }

  observe(state, word, code) {
    if (state.solved || state.remaining <= 0) throw new Error('This session has ended.');
    const guess = this.guessIndex(word, state);
    decode(code, this.profile.length);
    const actualWord = this.guesses[guess];
    const observation = { word: actualWord, code };
    const history = [...state.history, observation];
    const candidates = [...state.candidates].filter(id => this.scores.kernel(guess, id) === code);
    if (!candidates.length) {
      const conflict = this.contradiction(history, state, guess, code);
      const turns = conflict.turns.map(index => index + 1).join(', ');
      const error = new Error(`No answer matches the feedback on turn(s) ${turns}.`);
      error.conflict = conflict;
      throw error;
    }
    return { ...this.child(state, guess, code, candidates), history };
  }

  contradiction(history, state, guess, code) {
    const fits = (answer, turns) => turns.every(index => {
      const row = history[index];
      return score(row.word, this.answerWords[answer]) === row.code;
    });
    let turns = history.map((_, index) => index);
    for (const index of turns) {
      const reduced = turns.filter(other => other !== index);
      if (![...this.allAnswers].some(answer => fits(answer, reduced))) turns = reduced;
    }
    const wanted = decode(code, this.profile.length);
    const codes = new Set();
    for (const id of state.candidates) codes.add(this.scores.kernel(guess, id));
    const distance = candidate => decode(candidate, wanted.length)
      .reduce((sum, tile, index) => sum + Number(tile !== wanted[index]), 0);
    const nearest = [...codes].sort((a, b) => distance(a) - distance(b) || a - b).slice(0, 4);
    return { turns, nearest };
  }

  replay(history) {
    if (!Array.isArray(history) || history.length > this.profile.horizon) throw new Error('Invalid transcript length.');
    let state = this.initial();
    for (const row of history) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Invalid transcript row.');
      state = this.observe(state, row.word, row.code);
    }
    return state;
  }

  partition(candidates, guess, dense = false) {
    const buckets = new Map();
    const row = dense ? this.scores.row(guess) : null;
    const read = row ? id => row[id] : id => this.scores.kernel(guess, id);
    for (const id of candidates) {
      const code = read(id);
      const bucket = buckets.get(code);
      if (bucket) bucket.push(id);
      else buckets.set(code, [id]);
    }
    return buckets;
  }
}
