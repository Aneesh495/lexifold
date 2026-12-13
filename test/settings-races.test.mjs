import assert from 'node:assert/strict';
import test from 'node:test';
import { tinyPack } from '../src/pack.mjs';

const pack = (name, length = 5) => length === 5
  ? { ...tinyPack(), name }
  : { version: 1, name, locale: 'en-US', length, guesses: ['able'], answers: [['able', 1]] };
const response = value => ({ ok: true, json: async () => value });
let instance = 0;

// Run the studio's real event handlers, model, and persistence with controllable
// requests. A browser journey also covers the user-facing dialog controls.
async function openStudio(t) {
  const nodes = new Map();
  const queue = [];
  let saved;
  class Element {
    constructor() {
      this.children = [];
      this.handlers = new Map();
      this.value = '';
      this.open = false;
    }
    get selectedOptions() { return [{ value: this.value }]; }
    addEventListener(type, receive) { this.handlers.set(type, receive); }
    fire(type) { return this.handlers.get(type)?.({ preventDefault() {} }); }
    replaceChildren(...children) { this.children = children; }
    append(...children) { this.children.push(...children); }
    setAttribute() {}
    showModal() { this.open = true; }
    close() { this.open = false; this.fire('close'); }
  }
  const field = id => {
    if (!nodes.has(id)) nodes.set(id, new Element());
    return nodes.get(id);
  };
  t.mock.method(globalThis, 'fetch', () => queue.shift() ?? Promise.resolve(response(pack('Initial'))));
  const stub = (name, value) => {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  };
  stub('document', { getElementById: field, querySelectorAll: () => [], createElement: () => new Element() });
  stub('localStorage', { getItem: () => null, setItem: (_key, value) => { saved = JSON.parse(value); } });
  await import(`../web/studio.mjs?settings-test=${++instance}`);
  assert.equal(field('pack-label').textContent, 'INITIAL');
  function start(result, length = 5) {
    if (!field('settings-dialog').open) field('settings-toggle').fire('click');
    field('length').value = String(length);
    queue.push(result);
    return field('settings-form').fire('submit');
  }
  return { field, start, saved: () => saved };
}

test('an older lexicon cannot replace the newer session', async t => {
  const ui = await openStudio(t);
  const first = Promise.withResolvers();
  const stale = ui.start(first.promise);
  await ui.start(Promise.resolve(response(pack('New round', 4))), 4);
  first.resolve(response(pack('Old round')));
  await stale;
  assert.equal(ui.field('pack-label').textContent, 'NEW ROUND');
  assert.equal(ui.saved().profile.length, 4);
});

test('dismissing settings keeps the existing session after a pending fetch', async t => {
  const ui = await openStudio(t);
  const first = Promise.withResolvers();
  const stale = ui.start(first.promise);
  ui.field('settings-dialog').close();
  first.resolve(response(pack('Cancelled')));
  await stale;
  assert.equal(ui.field('pack-label').textContent, 'INITIAL');
});

test('an obsolete request cannot overwrite current dialog feedback', async t => {
  const ui = await openStudio(t);
  const first = Promise.withResolvers();
  const stale = ui.start(first.promise);
  ui.field('settings-dialog').close();
  ui.field('settings-toggle').fire('click');
  first.reject(Error('Outdated lexicon error'));
  await stale;
  assert.equal(ui.field('settings-error').hidden, true);
  assert.equal(ui.field('settings-dialog').open, true);
});

test('the current error stays visible and a retry can start a round', async t => {
  const ui = await openStudio(t);
  const current = Promise.withResolvers();
  const completing = ui.start(current.promise);
  current.reject(Error('Current lexicon error'));
  await completing;
  assert.equal(ui.field('settings-error').textContent, 'Current lexicon error');
  assert.equal(ui.field('settings-dialog').open, true);
  await ui.start(Promise.resolve(response(pack('Retry'))));
  assert.equal(ui.field('settings-dialog').open, false);
  assert.equal(ui.field('pack-label').textContent, 'RETRY');
});
