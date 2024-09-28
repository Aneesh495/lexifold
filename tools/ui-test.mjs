import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { chromium } from 'playwright';
import { makeChallenge } from '../src/host.mjs';
import { defaultProfile, tinyPack, validatePack } from '../src/pack.mjs';
import { atomic, json, local, project, sha, sourceIdentity } from './evidence-io.mjs';

const output = local(process.argv[2] ?? 'runs/ui');
await mkdir(output, { recursive: true });
const publicUrl = process.env.LEXIFOLD_UI_PUBLIC_URL;
const built = process.env.LEXIFOLD_UI_BUILD === '1';
const server = publicUrl ? null : spawn(process.execPath, ['tools/serve.mjs'], {
  cwd: project, env: { ...process.env, PORT: '0',
    ...(built ? { LEXIFOLD_SITE: 'dist', LEXIFOLD_MOUNT: '/lexifold' } : {}) },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const lines = server && createInterface({ input: server.stdout });
const base = publicUrl ? new URL(publicUrl) : new URL((await Promise.race([
  once(lines, 'line'),
  once(server, 'exit').then(([code]) => { throw new Error(`Server exited: ${code}`); }),
]))[0].split(' ')[1]);
if (!base.pathname.endsWith('/')) throw new Error('The app URL needs a trailing slash.');
let browser;
const checks = [];
const screenshots = {};
const failures = [];
const viewport = { width: 1320, height: 980 };
const record = async (name, action) => {
  const started = performance.now();
  await action();
  checks.push({ name, outcome: 'passed', wallMs: performance.now() - started });
  console.log(`Passed ${name}`);
};
const capture = async (page, filename, fixture) => {
  const path = join(output, filename);
  await page.screenshot({ path, fullPage: true, animations: 'disabled' });
  screenshots[filename] = { sha256: sha(await readFile(path)), viewport: page.viewportSize(), fixture };
};
const open = async options => {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  page.on('pageerror', error => failures.push(error.message));
  page.setDefaultTimeout(12000);
  await page.goto(new URL('?no-offline', base).href);
  await page.getByRole('heading', { name: 'Play a round' }).waitFor();
  await page.locator('#candidate-count').filter({ hasText: '2,585' }).waitFor();
  return { page, context };
};
const submit = async (page, value) => {
  await page.locator('#guess').fill(value);
  await page.locator('#guess').press('Enter');
};
const importData = async (page, data) => {
  await page.getByRole('button', { name: 'Challenge files' }).click();
  await page.locator('#file-input').setInputFiles({
    name: 'fixture.json', mimeType: 'application/json', buffer: Buffer.from(json(data)),
  });
  await page.locator('#files-dialog').waitFor({ state: 'hidden' });
};
const sampler = tinyPack();
const pack = validatePack({ version: 1, name: 'Duplicate fixture', length: 5, locale: 'en-US',
  guesses: ['allee', 'apple', 'peels'], answers: [['apple', 1]] });
const contest = { version: 1, type: 'lexifold-challenge', pack,
  challenge: await makeChallenge(pack, defaultProfile, '0123456789abcdef0123456789abcdef') };
const manualProfile = { ...defaultProfile, prior: 'frequency' };
const observations = [['allee', [2, 1, 0, 0, 2]], ['belle', [0, 0, 0, 2, 2]]];

try {
  browser = await chromium.launch(process.env.LEXIFOLD_CHROMIUM_CHANNEL
    ? { channel: process.env.LEXIFOLD_CHROMIUM_CHANNEL } : {});
  await record('Keyboard solo, duplicate feedback, sound, and solved terminal', async () => {
    const { page, context } = await open();
    await importData(page, contest);
    await page.locator('#pack-label').filter({ hasText: 'DUPLICATE FIXTURE' }).waitFor();
    assert.equal(await page.locator('#recommendation').isHidden(), true);
    await page.getByRole('button', { name: 'Sound off' }).click();
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'true');
    await submit(page, 'app');
    await page.locator('#form-error').filter({ hasText: '5 English letters' }).waitFor();
    await submit(page, 'allee');
    const labels = await page.locator('#turns .tile').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
    assert.deepEqual(labels, ['A, Exact', 'L, Elsewhere', 'L, Absent', 'E, Absent', 'E, Exact']);
    await submit(page, 'apple');
    await page.getByText('Solved in 2 guesses.').waitFor();
    assert.equal(await page.locator('#reveal').isHidden(), true);
    await context.close();
  });
  await record('Observation demo, exact review, rejected feedback, undo and reload', async () => {
    const { page, context } = await open();
    await importData(page, sampler);
    await page.getByRole('button', { name: 'Observe' }).click();
    await page.getByRole('heading', { name: 'Record observations' }).waitFor();
    await page.getByRole('button', { name: 'New session' }).click();
    await page.locator('#prior').selectOption('frequency');
    await page.getByRole('button', { name: 'Start session' }).click();
    for (const [word, feedback] of observations) {
      await page.locator('#guess').fill(word);
      for (const [index, tile] of feedback.entries()) {
        for (let i = 0; i < tile; i++) {
          await page.locator('#tile-editor button').nth(index).press('Space');
        }
      }
      await page.getByRole('button', { name: 'Record clue' }).click();
    }
    await page.locator('#analysis-status').filter({ hasText: 'Exact success result' }).waitFor();
    assert.equal(await page.locator('#candidate-count').textContent(), '4');
    assert.equal(await page.locator('#opener').textContent(), 'apple');
    await page.getByText('Entropy prefers ANGLE', { exact: false }).waitFor();
    await capture(page, 'studio-desktop.png', { pack: sampler.name, profile: manualProfile, observations });
    await page.getByRole('button', { name: 'Review turn 2, 4 answers' }).click();
    await page.getByText('Before feedback').waitFor();
    await page.getByRole('button', { name: 'Back to current' }).click();
    await submit(page, 'alleE');
    await page.locator('#form-error').filter({ hasText: 'No answer matches' }).waitFor();
    assert.equal(await page.locator('#turns li').count(), 2);
    await page.getByRole('button', { name: 'Undo observation' }).click();
    await page.reload();
    await page.getByRole('heading', { name: 'Record observations' }).waitFor();
    assert.equal(await page.locator('#turns li').count(), 1);
    await context.close();
  });
  await record('Identical challenge ID across import, race and snapshot recovery', async () => {
    const { page, context } = await open();
    await importData(page, contest);
    const id = await page.locator('#challenge-label').textContent();
    await page.getByRole('button', { name: 'Race', exact: true }).click();
    await page.getByRole('heading', { name: 'Race the solver' }).waitFor();
    assert.equal(await page.locator('#challenge-label').textContent(), id);
    await submit(page, 'apple');
    await page.getByText('Race tied.', { exact: false }).waitFor();
    assert.equal(await page.locator('#bot-turns li').count(), 1);
    await page.getByRole('button', { name: 'Challenge files' }).click();
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export snapshot' }).click();
    const file = await downloaded;
    const payload = JSON.parse(await readFile(await file.path(), 'utf8'));
    assert.equal(payload.challenge.id, contest.challenge.id);
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.getByRole('heading', { name: 'Play a round' }).waitFor();
    await importData(page, payload);
    await page.getByText('Race tied.', { exact: false }).waitFor();
    await context.close();
  });
  await record('Solver step and explicit reveal after a failed round', async () => {
    const { page, context } = await open();
    await importData(page, contest);
    await page.getByRole('button', { name: 'Solver', exact: true }).click();
    await page.getByRole('button', { name: 'Run solver turn' }).click();
    await page.getByText('Solved in 1 guess.').waitFor();
    const rules = { ...defaultProfile, horizon: 1 };
    const oneTurn = { ...contest, challenge: await makeChallenge(pack, rules, contest.challenge.seed) };
    await importData(page, oneTurn);
    await submit(page, 'allee');
    await page.getByText('Guess limit reached.').waitFor();
    await page.getByRole('button', { name: 'Reveal answer' }).click();
    await page.getByText('Answer: APPLE.', { exact: false }).waitFor();
    await context.close();
  });
  await record('Held worker cancellation and retry', async () => {
    const { page, context } = await open();
    await importData(page, contest);
    let observed, release, settled;
    const engaged = new Promise(resolve => { observed = resolve; });
    const gate = new Promise(resolve => { release = resolve; });
    const done = new Promise(resolve => { settled = resolve; });
    const intercept = '**/web/solver-worker.mjs';
    await page.route(intercept, async route => {
      observed();
      await gate;
      try { await route.continue(); } catch {}
      settled();
    });
    await page.getByRole('button', { name: 'Analyze', exact: true }).click();
    await engaged;
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    release();
    await done;
    await page.getByText('Analysis cancelled.', { exact: true }).waitFor();
    assert.equal(await page.locator('#recommendation').isHidden(), true);
    await page.unroute(intercept);
    await page.getByRole('button', { name: 'Analyze', exact: true }).click();
    await page.locator('#opener').filter({ hasText: 'apple' }).waitFor();
    await context.close();
  });
  await record('Proof navigation, mobile resize and installed offline reload', async () => {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    page.on('pageerror', error => failures.push(error.message));
    await page.goto(base.href);
    await page.evaluate(async () => {
      await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Offline worker installation timed out.')), 12000);
      })]);
      if (!navigator.serviceWorker.controller) await new Promise(resolve => {
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
      });
    });
    await page.getByRole('button', { name: 'Open proof explorer' }).click();
    await page.locator('#proof-selection').waitFor();
    const branch = page.locator('#proof-view div').last().getByRole('button').first();
    await branch.click();
    assert.equal(await page.getByRole('button', { name: 'Back one branch' }).isEnabled(), true);
    await page.getByRole('button', { name: 'Back one branch' }).click();
    await capture(page, 'studio-proof.png', { proof: await page.locator('#proof-selection option:checked').textContent(), path: [] });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('heading', { name: 'Play a round' }).waitFor();
    await page.getByRole('button', { name: 'New session' }).click();
    await page.locator('#locale').selectOption('en-GB');
    await page.locator('#length').selectOption('4');
    await page.getByRole('button', { name: 'Start session' }).click();
    await page.locator('#profile-label').filter({ hasText: '4 letters · en-GB' }).waitFor();
    await capture(page, 'studio-mobile.png', { locale: 'en-GB', length: 4, offline: true });
    await context.close();
  });
  assert.deepEqual(failures, []);
  await atomic(join(output, 'browser.json'), json({ browser: browser.version(), viewport,
    root: base.pathname, node: process.version, source: (await sourceIdentity()).sha256, checks, screenshots }));
} finally {
  await browser?.close();
  lines?.close();
  server?.kill();
}
