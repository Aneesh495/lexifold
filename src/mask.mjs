export class Mask {
  constructor(size) {
    // Word addressing uses unsigned 32-bit bitwise indices. Reject invalid
    // cardinalities before allocation or producing a contradictory count.
    if (!Number.isSafeInteger(size) || size < 0 || size > 2 ** 32) {
      throw new RangeError('Mask size outside its integer address domain');
    }
    this.size = size;
    this.words = new Uint32Array(Math.ceil(size / 32));
    this.count = 0;
  }

  static from(size, values) {
    const mask = new Mask(size);
    for (const value of values) mask.add(value);
    return mask;
  }

  static full(size) {
    const mask = new Mask(size);
    mask.words.fill(0xffffffff);
    if (size % 32 !== 0) mask.words[mask.words.length - 1] = 0xffffffff >>> (32 - size % 32);
    mask.count = size;
    return mask;
  }

  add(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.size) throw new RangeError('Mask index outside its integer domain');
    const bit = 1 << (index & 31);
    const word = index >>> 5;
    if (!(this.words[word] & bit)) {
      this.words[word] |= bit;
      this.count++;
    }
  }

  has(index) {
    return Number.isInteger(index) && index >= 0 && index < this.size && Boolean(this.words[index >>> 5] & (1 << (index & 31)));
  }

  *[Symbol.iterator]() {
    for (let index = 0; index < this.words.length; index++) {
      let bits = this.words[index];
      while (bits) {
        const lowest = bits & -bits;
        yield index * 32 + 31 - Math.clz32(lowest);
        bits ^= lowest;
      }
    }
  }

  filter(predicate) {
    const result = new Mask(this.size);
    for (const index of this) if (predicate(index)) result.add(index);
    return result;
  }

  key() {
    return this.words.join('.');
  }
}
