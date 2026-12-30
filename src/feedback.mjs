export const marks = ['Absent', 'Elsewhere', 'Exact'];
export const perfect = length => 3 ** length - 1;

export function encode(tiles) {
  return tiles.reduceRight((result, tile) => result * 3 + tile, 0);
}

export function decode(code, length) {
  if (!Number.isInteger(code) || code < 0 || code > perfect(length)) {
    throw new RangeError('Feedback code is outside the word length.');
  }
  return Array.from({ length }, () => {
    const tile = code % 3;
    code = Math.floor(code / 3);
    return tile;
  });
}

export function score(guess, answer) {
  if (guess.length !== answer.length) throw new RangeError('Word lengths differ.');
  const remaining = new Map();
  const tiles = Array(guess.length).fill(0);
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === answer[i]) tiles[i] = 2;
    else remaining.set(answer[i], (remaining.get(answer[i]) ?? 0) + 1);
  }
  for (let i = 0; i < guess.length; i++) {
    const count = remaining.get(guess[i]) ?? 0;
    if (tiles[i] === 0 && count > 0) {
      tiles[i] = 1;
      remaining.set(guess[i], count - 1);
    }
  }
  return encode(tiles);
}

// Each word occupies a fixed-width record of alphabet indices.
export function packLetters(words, length) {
  const buffer = new Uint8Array(words.length * length);
  for (let word = 0; word < words.length; word++) {
    for (let offset = 0; offset < length; offset++) {
      buffer[word * length + offset] = words[word].charCodeAt(offset) - 97;
    }
  }
  return buffer;
}

export function makeAsciiKernel(guesses, answers, length) {
  const left = packLetters(guesses, length);
  const right = packLetters(answers, length);
  const counts = new Uint8Array(26);
  const powers = Array.from({ length }, (_, index) => 3 ** index);
  return (guess, answer) => {
    const g = guess * length;
    const a = answer * length;
    counts.fill(0);
    let result = 0;
    let exact = 0;
    for (let index = 0; index < length; index++) {
      if (left[g + index] === right[a + index]) {
        result += 2 * powers[index];
        exact |= 1 << index;
      } else {
        counts[right[a + index]]++;
      }
    }
    for (let index = 0; index < length; index++) {
      const letter = left[g + index];
      if ((exact & (1 << index)) === 0 && counts[letter] > 0) {
        result += powers[index];
        counts[letter]--;
      }
    }
    return result;
  };
}

export class Scores {
  constructor(guesses, answers, length, { bytes = 24 * 1024 ** 2, accelerate = true } = {}) {
    if (!Number.isSafeInteger(bytes) || bytes < 0) throw new RangeError('Invalid score cache byte budget.');
    this.guesses = guesses.length;
    this.kernel = accelerate
      ? makeAsciiKernel(guesses, answers, length)
      : (guess, answer) => score(guesses[guess], answers[answer]);
    this.length = length;
    this.answers = answers.length;
    this.ArrayType = length <= 5 ? Uint8Array : Uint16Array;
    this.missing = length <= 5 ? 255 : 65535; // Outside the feedback trit domain.
    this.block = 256;
    this.blocks = Math.ceil(this.answers / this.block);
    this.limit = Math.max(0, Math.floor(bytes / (this.block * this.ArrayType.BYTES_PER_ELEMENT)));
    this.cache = new Map();
  }

  get(guess, answer) {
    if (!Number.isSafeInteger(guess) || guess < 0 || guess >= this.guesses ||
        !Number.isSafeInteger(answer) || answer < 0 || answer >= this.answers) {
      throw new RangeError('Score record index is outside the corpus.');
    }
    if (this.limit === 0) return this.kernel(guess, answer);
    const block = Math.floor(answer / this.block);
    const key = guess * this.blocks + block;
    let page = this.cache.get(key);
    if (page) {
      this.cache.delete(key);
    } else {
      const first = block * this.block;
      // A single record lookup need not materialize its entire cache page.
      page = new this.ArrayType(Math.min(this.block, this.answers - first)).fill(this.missing);
      if (this.cache.size >= this.limit) this.cache.delete(this.cache.keys().next().value);
    }
    this.cache.set(key, page);
    const offset = answer % this.block;
    if (page[offset] === this.missing) page[offset] = this.kernel(guess, answer);
    return page[offset];
  }

  // Fill only the requested answer records in bounded cache pages.
  // Previously computed records, including dense rows, are still reusable.
  selected(guess, ids, into) {
    if (!Number.isSafeInteger(guess) || guess < 0 || guess >= this.guesses) {
      throw new RangeError('Score record index is outside the corpus.');
    }
    if (!(into instanceof this.ArrayType) || into.length < this.answers) {
      throw new RangeError('Score row destination must have the correct unsigned width and capacity.');
    }
    let previous = -1, page = null;
    for (const answer of ids) {
      if (!Number.isSafeInteger(answer) || answer < 0 || answer >= this.answers) {
        throw new RangeError('Score record index is outside the corpus.');
      }
      if (this.limit === 0) { into[answer] = this.kernel(guess, answer); continue; }
      const block = Math.floor(answer / this.block);
      if (block !== previous) {
        const key = guess * this.blocks + block;
        page = this.cache.get(key);
        if (page) this.cache.delete(key);
        else {
          page = new this.ArrayType(Math.min(this.block, this.answers - block * this.block)).fill(this.missing);
          if (this.cache.size >= this.limit) this.cache.delete(this.cache.keys().next().value);
        }
        this.cache.set(key, page);
        previous = block;
      }
      const offset = answer % this.block;
      if (page[offset] === this.missing) page[offset] = this.kernel(guess, answer);
      into[answer] = page[offset];
    }
    return into;
  }

  // Dense traversal amortizes LRU bookkeeping across a whole block.
  row(guess, into = new this.ArrayType(this.answers)) {
    if (!Number.isSafeInteger(guess) || guess < 0 || guess >= this.guesses) {
      throw new RangeError('Score record index is outside the corpus.');
    }
    if (!(into instanceof this.ArrayType) || into.length < this.answers) {
      throw new RangeError('Score row destination must have the correct unsigned width and capacity.');
    }
    if (this.limit === 0) {
      for (let answer = 0; answer < this.answers; answer++) into[answer] = this.kernel(guess, answer);
      return into;
    }
    for (let block = 0; block < this.blocks; block++) {
      const first = block * this.block;
      this.get(guess, first);
      const page = this.cache.get(guess * this.blocks + block);
      if (page) {
        if (page.includes(this.missing)) for (let i = 0; i < page.length; i++) if (page[i] === this.missing) page[i] = this.kernel(guess, first + i);
        into.set(page, first);
      }
      else for (let i = first; i < Math.min(first + this.block, this.answers); i++) {
        into[i] = this.kernel(guess, i);
      }
    }
    return into;
  }
}
