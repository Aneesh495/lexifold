import assert from 'node:assert/strict';
import { Scores, decode, score } from '../src/feedback.mjs';
import { perfect } from '../src/feedback.mjs';
import { oracle } from './oracle.mjs';

function words(length, alphabet) {
  let list = [''];
  for (let i = 0; i < length; i++) list = list.flatMap(prefix => alphabet.map(letter => prefix + letter));
  return list;
}

let checks = 0;
for (const length of [3, 4, 5, 6, 7, 8]) {
  const samples = words(length, length < 6 ? ['a', 'b', 'c'] : ['a', 'b']);
  const dense = new Scores(samples, samples, length, { bytes: 1024 });
  const fallback = new Scores(samples, samples, length, { bytes: 0, accelerate: false });
  for (const [i, guess] of samples.entries()) {
    const row = dense.row(i);
    for (const [j, answer] of samples.entries()) {
      const reference = oracle(guess, answer);
      assert.equal(decode(reference, length).length, length);
      assert.equal(score(guess, answer), reference);
      assert.equal(row[j], reference);
      assert.equal(fallback.get(i, j), reference);
      assert.equal(reference === perfect(length), guess === answer);
      checks++;
    }
  }
}
console.log(`Independent scorer matched both dispatch paths on ${checks} word pairs.`);
