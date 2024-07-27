import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { defaultProfile, validatePack } from '../src/pack.mjs';
import { Model } from '../src/model.mjs';

test('every shipped dialect and length is playable with its full native weight range', async () => {
  const folder = new URL('../data/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.json', folder)));
  for (const [file, counts] of Object.entries(manifest.profiles)) {
    const pack = validatePack(JSON.parse(await readFile(new URL(file, folder))));
    assert.equal(pack.guesses.length, counts.guesses);
    assert.equal(pack.answers.length, counts.answers);
    const model = new Model(pack, { ...defaultProfile, locale: pack.locale, length: pack.length, prior: 'frequency' });
    assert.equal(model.initial().candidates.count, counts.answers);
    assert.ok(Number.isSafeInteger((defaultProfile.horizon + 1) * model.mass(model.initial().candidates)));
  }
});
