import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { chromium } from 'playwright';
import { tinyPack } from '../src/pack.mjs';

const server = spawn(process.execPath, ['tools/serve.mjs'], {
  env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'],
});
const lines = createInterface({ input: server.stdout });
let browser;
try {
  const [line] = await Promise.race([
    once(lines, 'line'),
    once(server, 'exit').then(([code]) => { throw new Error(`Server exited: ${code}`); }),
  ]);
  const base = new URL(line.split(' ')[1]);
  browser = await chromium.launch();
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.setDefaultTimeout(10000);
  await page.addInitScript(() => {
    // Native event dispatch does not expose the Promise returned by an async
    // listener. Count settled handlers without changing their resolution.
    window.settingsSettled = 0;
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (this.id === 'settings-form' && type === 'submit') {
        return add.call(this, type, async event => {
          try { await listener.call(this, event); }
          finally { ++window.settingsSettled; }
        }, options);
      }
      return add.call(this, type, listener, options);
    };
  });
  await page.goto(new URL('?no-offline', base).href);
  await page.locator('#candidate-count').filter({ hasText: '2,585' }).waitFor();
  const release = Promise.withResolvers();
  await page.route('**/data/en-US-5.json', async route => {
    await release.promise;
    await route.fulfill({ json: { ...tinyPack(), name: 'Obsolete browser fixture' } });
  });

  await page.getByRole('button', { name: 'New session' }).click();
  const request = page.waitForRequest('**/data/en-US-5.json');
  await page.getByRole('button', { name: 'Start session' }).click();
  await request;
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'New session' }).click();
  await page.getByLabel('Word length').selectOption('4');
  await page.getByRole('button', { name: 'Start session' }).click();
  await page.waitForFunction(() => window.settingsSettled === 1);
  const selected = await page.locator('#profile-label').textContent();
  assert.match(selected, /^4 letters/);
  assert.equal(await page.locator('#candidate-count').textContent(), '1,719');
  release.resolve();
  await page.waitForFunction(() => window.settingsSettled === 2);
  assert.equal(await page.locator('#profile-label').textContent(), selected,
    'a dismissed settings request changed the newer round');
  await page.reload();
  await page.locator('#profile-label').filter({ hasText: '4 letters' }).waitFor();
  console.log('Passed: a cancelled lexicon request cannot replace the newer round.');
} finally {
  await browser?.close();
  lines.close();
  server.kill();
}
