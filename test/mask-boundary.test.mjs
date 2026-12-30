import assert from 'node:assert/strict';
import test from 'node:test';
import { Mask } from '../src/mask.mjs';

test('bitset membership is integral and cannot exceed its logical size', () => {
  for (const size of [0, 1, 31, 32, 33, 63, 64, 65]) {
    const mask = new Mask(size);
    for (const bad of [-1, -0.25, size, size + 1, 2 ** 32, NaN, Infinity, 0.5, '0']) {
      assert.throws(() => mask.add(bad), RangeError);
      assert.equal(mask.has(bad), false);
      assert.equal(mask.count, 0);
      assert.deepEqual([...mask], []);
    }
    for (let i=0;i<size;i++) { mask.add(i); mask.add(i); }
    assert.equal(mask.count, size);
    assert.deepEqual([...mask], [...Mask.full(size)]);
  }
});


test('mask cardinality and address domain are established at construction', () => {
  for (const invalid of [-1, -0.25, 1.5, NaN, Infinity, '3', true, undefined, 2 ** 32 + 1]) {
    assert.throws(() => new Mask(invalid), /mask size/i);
    assert.throws(() => Mask.full(invalid), /mask size/i);
    assert.throws(() => Mask.from(invalid, []), /mask size/i);
  }
  for (const size of [0, 1, 31, 32, 33, 65]) {
    const empty = new Mask(size), full = Mask.full(size);
    assert.equal(empty.count, 0);
    assert.equal(full.count, size);
    assert.deepEqual([...full], Array.from({length:size}, (_, index) => index));
    assert.deepEqual([...Mask.from(size, full)], [...full]);
  }
});
