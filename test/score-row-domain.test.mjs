import test from 'node:test';
import assert from 'node:assert/strict';
import { Scores, score } from '../src/feedback.mjs';

test('dense score destinations cannot truncate exact feedback or drop records depending on cache size', () => {
  const words = ['aaaaaaaa', 'aaaaaaab', 'bbbbbbbb'];
  for (const bytes of [0, 4096]) {
    const scores = new Scores(words, words, 8, {bytes});
    assert.throws(() => scores.row(0, new Uint8Array(words.length)), /score row destination/i);
    assert.throws(() => scores.row(0, new Uint16Array(words.length - 1)), /score row destination/i);
    const into = new Uint16Array(words.length + 1).fill(123);
    assert.equal(scores.row(0, into), into);
    assert.deepEqual([...into], [...words.map(word => score(words[0], word)), 123]);
  }
});
