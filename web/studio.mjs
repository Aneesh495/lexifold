import { decode, encode, marks } from '../src/feedback.mjs';
import { defaultProfile, limits, tinyPack, validateProfile } from '../src/pack.mjs';
import { newSession, parseImport, restore, snapshot } from '../src/snapshot.mjs';
import { mountExplorer } from './explorer.mjs';

const $ = id => document.getElementById(id);
const symbols = ['·', '↔', '✓'];
const names = { solo: 'Play a round', manual: 'Record observations', step: 'Step through a solution', race: 'Race the solver' };
const legalNames = { open: 'Open', hints: 'Revealed hints', consistent: 'Clue consistency' };
const liveKey = 'lexifold:snapshot:v1';
let session;
let customPack;
let display;
let notes = [];
let audio;
let sound = false;
let task;
let botTask;
let recommendation;
let review;
let allowAnalysis = false;
let transition = 0;
let settingsRequest = 0;
const number = new Intl.NumberFormat('en-US');

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function message(id, text = '') {
  const target = $(id);
  target.textContent = text;
  target.hidden = !text;
}

function feedbackTiles(word, code, compact = false) {
  const group = node('span', undefined, compact ? 'marks' : 'tiles');
  for (const [index, tile] of decode(code, session.model.profile.length).entries()) {
    if (compact) {
      const badge = node('span', symbols[tile], `mark mark-${tile}`);
      badge.setAttribute('aria-label', marks[tile]);
      group.append(badge);
    } else {
      const badge = node('span', word[index].toUpperCase(), `tile mark-${tile}`);
      badge.setAttribute('aria-label', `${word[index].toUpperCase()}, ${marks[tile]}`);
      const symbol = node('small', symbols[tile]);
      symbol.setAttribute('aria-hidden', 'true');
      badge.append(symbol);
      group.append(badge);
    }
  }
  return group;
}

function drawRows(state, target, interactive) {
  target.replaceChildren();
  const len = session.model.profile.length;
  let audited = session.model.initial();
  for (const [index, row] of state.history.entries()) {
    const line = node('li', undefined, 'turn');
    line.append(node('span', String(index + 1).padStart(2, '0'), 'turn-number'),
      feedbackTiles(row.word, row.code));
    if (interactive) {
      const previous = audited;
      audited = session.model.observe(previous, row.word, row.code);
      const button = node('button', number.format(audited.candidates.count));
      button.type = 'button';
      button.setAttribute('aria-label', `Review turn ${index + 1}, ${audited.candidates.count} answers`);
      button.addEventListener('click', () => {
        review = { index, previous, row, after: session.model.observe(previous, row.word, row.code) };
        showReview();
      });
      line.append(button);
    } else {
      line.append(node('span', row.code === 3 ** len - 1 ? 'Solved' : '', 'turn-number'));
    }
    target.append(line);
  }
}

function drawEditor() {
  const guess = $('guess').value;
  const buttons = [...$('tile-editor').children];
  if (buttons.length !== notes.length) {
    $('tile-editor').replaceChildren(...notes.map((_, index) => {
      const button = node('button');
      button.type = 'button';
      button.addEventListener('click', () => {
        notes[index] = (notes[index] + 1) % 3;
        drawEditor();
      });
      return button;
    }));
  }
  [...$('tile-editor').children].forEach((button, index) => {
    const tile = notes[index];
    const letter = guess[index]?.toUpperCase() || '·';
    button.className = `tile mark-${tile}`;
    button.replaceChildren(document.createTextNode(letter), node('small', symbols[tile]));
    button.setAttribute('aria-label', `Position ${index + 1}, ${letter}, ${marks[tile]}`);
  });
}

function posterior(state) {
  const total = session.model.mass(state.candidates);
  let entropy = 0;
  for (const answer of state.candidates) {
    const share = session.model.weights[answer] / total;
    entropy -= share * Math.log2(share);
  }
  $('candidate-count').textContent = number.format(state.candidates.count);
  $('candidate-bits').textContent = entropy.toFixed(2);
  const { prior } = session.model.profile;
  $('bias').textContent = prior === 'frequency'
    ? 'Language frequency affects the analysis. Challenge answers are drawn uniformly.'
    : 'All eligible answers have the same prior weight.';
}

function drawBranches(branches, label) {
  $('branch-label').textContent = label ?? '';
  $('branches').replaceChildren();
  for (const branch of [...branches].sort((a, b) => b.count - a.count || a.code - b.code).slice(0, 6)) {
    const line = node('li');
    const bar = node('span', undefined, 'bar');
    const inner = node('span');
    inner.style.width = `${branch.mass * 100}%`;
    bar.append(inner);
    bar.setAttribute('aria-hidden', 'true');
    line.append(feedbackTiles('', branch.code, true), bar, node('span', `${branch.count} · ${(branch.mass * 100).toFixed(0)}%`));
    $('branches').append(line);
  }
}

function showReview() {
  const { index, previous, row, after } = review;
  stopAnalysis();
  $('review-label').textContent = `Turn ${index + 1} · ${row.word.toUpperCase()}`;
  $('analyze').textContent = 'Back to current';
  $('recommendation').hidden = true;
  posterior(after);
  const guess = session.model.guessId.get(row.word);
  const denominator = session.model.mass(previous.candidates);
  const branches = [...session.model.partition(previous.candidates, guess)].map(([code, ids]) =>
    ({ code, count: ids.length, mass: session.model.mass(ids) / denominator }));
  drawBranches(branches, 'Before feedback');
  const worst = Math.max(...branches.map(branch => branch.count));
  $('analysis-status').textContent = `Worst branch before feedback: ${worst} possible answers.`;
  if (previous.solved || !previous.remaining || !activeAnalysis(session.kind)) return;
  startAnalysis({ state: previous, review: true, probe: row.word });
}

function setRecommendation(data) {
  recommendation = data;
  $('recommendation').hidden = false;
  $('opener').textContent = data.word;
  $('analysis-status').textContent = data.status;
  $('use-opener').hidden = Boolean(review);
  $('bounds').textContent = data.boundsText ?? '';
  $('comparison').textContent = data.comparison ?? '';
  $('alternatives').replaceChildren(...(data.alternatives ?? []).map(item =>
    node('span', `${item.word.toUpperCase()} · ${item.bits.toFixed(2)} bits`)));
  if (!review) drawBranches(data.branches, data.word.toUpperCase());
}

function stopAnalysis() {
  task?.terminate();
  task = undefined;
}

function startAnalysis(options = {}) {
  const { model } = session;
  const state = options.state ?? session.state;
  if (state.solved || !state.remaining) {
    $('analysis-status').textContent = 'Session complete.';
    $('analyze').textContent = 'Analyze';
    return;
  }
  stopAnalysis();
  $('analysis-status').textContent = options.review ? 'Comparing turn alternatives…' : 'Analyzing possible moves…';
  if (!options.review) $('analyze').textContent = 'Cancel';
  $('recommendation').hidden = true;
  const worker = new Worker(new URL('./solver-worker.mjs', import.meta.url), { type: 'module' });
  task = worker;
  const finish = (data) => {
    if (task !== worker) return;
    stopAnalysis();
    if (!options.review) $('analyze').textContent = 'Analyze';
    if (data.type === 'error') $('analysis-status').textContent = data.message;
    else setRecommendation(data);
  };
  worker.onmessage = ({ data }) => {
    if (task !== worker) return;
    if (data.type === 'progress') setRecommendation(data);
    else finish(data);
  };
  worker.onerror = () => finish({ type: 'error', message: 'The analysis worker could not finish.' });
  worker.postMessage({ pack: model.pack, profile: model.profile, history: state.history,
    objective: $('objective').value, probe: options.probe, budget: 650 });
}

function save() {
  try {
    const encoded = JSON.stringify({ ...snapshot(session), origin: display, allowAnalysis });
    if (new TextEncoder().encode(encoded).length > limits.maxImportBytes) throw new Error();
    localStorage.setItem(liveKey, encoded);
  } catch {
    message('fatal', 'The browser could not save this session. Export a snapshot to keep it.');
  }
}

function activeAnalysis(kind) {
  return allowAnalysis || kind === 'manual' || kind === 'step';
}

function render({ analyze = true } = {}) {
  const { kind, state, model, challenge, bot } = session;
  const over = state.solved || !state.remaining;
  $('pack-label').textContent = model.pack.name.toUpperCase();
  $('round-heading').textContent = names[kind];
  $('round-budget').textContent = `${state.remaining} / ${model.profile.horizon} left`;
  $('profile-label').textContent = `${model.profile.length} letters · ${model.profile.locale} · ${legalNames[model.profile.mode]}`;
  $('challenge-label').textContent = challenge ? `ID ${challenge.id.slice(0, 8)}` : 'Manual';
  for (const control of document.querySelectorAll('[data-kind]')) {
    control.setAttribute('aria-pressed', String(control.dataset.kind === kind));
  }
  drawRows(state, $('turns'), true);
  $('guess-form').hidden = over || kind === 'step';
  $('guess').maxLength = model.profile.length;
  $('guess').placeholder = 'A'.repeat(model.profile.length);
  $('submit').textContent = kind === 'manual' ? 'Record clue' : 'Submit guess';
  $('manual-tiles').hidden = kind !== 'manual';
  $('guess-label').textContent = kind === 'manual' ? 'Observed guess' : 'Your guess';
  $('bot-step').textContent = kind === 'race' ? 'Continue bot lane' : 'Run solver turn';
  $('bot-step').hidden = !((kind === 'step' && !over)
    || (kind === 'race' && (over || bot.history.length < state.history.length) && !bot.solved && bot.remaining));
  $('bot-cancel').hidden = !botTask;
  $('undo').hidden = kind !== 'manual' || !state.history.length;
  $('reveal').hidden = !session.host || !over || session.revealed || state.solved;
  const result = state.solved ? `Solved in ${state.history.length} ${state.history.length === 1 ? 'guess' : 'guesses'}.`
    : over ? 'Guess limit reached.' : '';
  let outcome = result;
  if (kind === 'race' && over && (bot.solved || !bot.remaining)) {
    const humanTurns = state.solved ? state.history.length : Infinity;
    const botTurns = bot.solved ? bot.history.length : Infinity;
    outcome += humanTurns === botTurns ? ' Race tied.' : humanTurns < botTurns ? ' You win the race.' : ' The bot wins the race.';
  }
  message('result', session.revealed ? `${outcome} Answer: ${session.host.reveal().toUpperCase()}.` : outcome);
  $('race').hidden = kind !== 'race';
  if (kind === 'race') {
    drawRows(bot, $('bot-turns'), false);
    $('bot-status').textContent = bot.solved ? `Solved in ${bot.history.length}`
      : !bot.remaining ? 'Guess limit reached' : botTask ? 'Thinking…' : `${bot.remaining} left`;
  }
  if (kind === 'manual') drawEditor();
  $('proof').hidden = false;
  if (analyze) {
    review = undefined;
    recommendation = undefined;
    stopAnalysis();
    posterior(state);
    $('review-label').textContent = 'Current state';
    $('recommendation').hidden = true;
    drawBranches([]);
    if (over || activeAnalysis(kind)) startAnalysis();
    else {
      $('analyze').textContent = 'Analyze';
      $('analysis-status').textContent = 'Select Analyze to show suggested guesses.';
    }
  }
}

function tone(tiles) {
  if (!sound || !audio) return;
  for (const [index, tile] of tiles.entries()) {
    const at = audio.currentTime + index * .11;
    const voice = audio.createOscillator();
    const envelope = audio.createGain();
    voice.frequency.value = [250, 420, 650][tile];
    envelope.gain.setValueAtTime(.0001, at);
    envelope.gain.exponentialRampToValueAtTime(.06, at + .02);
    envelope.gain.exponentialRampToValueAtTime(.0001, at + .1);
    voice.connect(envelope).connect(audio.destination);
    voice.start(at);
    voice.stop(at + .11);
  }
}

function clearInput() {
  $('guess').value = '';
  notes.fill(0);
  message('form-error');
}

function applyGuess(word, code) {
  session.state = session.model.observe(session.state, word, code);
  tone(decode(code, session.model.profile.length));
  clearInput();
  save();
  render();
}

function botMove() {
  if (botTask) return;
  const selected = session;
  const state = selected.kind === 'race' ? selected.bot : selected.state;
  if (!state.remaining || state.solved) return;
  const worker = new Worker(new URL('./solver-worker.mjs', import.meta.url), { type: 'module' });
  botTask = worker;
  $('bot-step').disabled = true;
  $('bot-cancel').hidden = false;
  $('bot-status').textContent = 'Thinking…';
  const finish = data => {
    if (botTask !== worker || selected !== session) return;
    worker.terminate();
    botTask = undefined;
    $('bot-step').disabled = false;
    $('bot-cancel').hidden = true;
    try {
      if (data.type === 'error') throw new Error(data.message);
      const word = data.word;
      const code = session.host.feedback(word);
      if (selected.kind === 'race') {
        selected.bot = selected.model.observe(state, word, code);
        save();
        render({ analyze: false });
      } else applyGuess(word, code);
    } catch (error) {
      message('fatal', error.message);
    }
  };
  worker.onmessage = ({ data }) => {
    if (data.type !== 'progress') finish(data);
  };
  worker.onerror = () => finish({ type: 'error', message: 'The bot worker could not finish.' });
  const { model } = selected;
  worker.postMessage({ pack: model.pack, profile: model.profile, history: state.history,
    objective: 'success', budget: 350 });
}

async function selectSession(build, source = display, showAnalysis = false) {
  const generation = ++transition;
  const selected = await build;
  if (generation !== transition) return;
  botTask?.terminate();
  botTask = undefined;
  $('bot-step').disabled = false;
  stopAnalysis();
  session = selected;
  display = source;
  allowAnalysis = showAnalysis;
  notes = Array(session.model.profile.length).fill(0);
  clearInput();
  message('fatal');
  save();
  render();
}

async function builtin(locale, length) {
  const response = await fetch(new URL(`../data/${locale}-${length}.json`, import.meta.url));
  if (!response.ok) throw new Error('Could not open the built-in lexicon.');
  return response.json();
}

function syncSettings() {
  const option = $('source').selectedOptions[0].value;
  const pack = option === 'tiny' ? tinyPack() : option === 'custom' ? customPack : null;
  for (const [id, key] of [['length', 'length'], ['locale', 'locale']]) {
    $(id).disabled = Boolean(pack);
    if (pack) $(id).value = pack[key];
  }
}

function download(type, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }));
  const link = node('a');
  link.download = `lexifold-${type}.json`;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

$('guess').addEventListener('input', drawEditor);
$('guess-form').addEventListener('submit', event => {
  event.preventDefault();
  if (session.kind === 'race' && (botTask || (!session.bot.solved && session.bot.remaining
      && session.bot.history.length < session.state.history.length))) {
    message('form-error', botTask ? 'The bot is finishing this turn.' : 'Continue the bot lane first.');
    return;
  }
  try {
    const id = session.model.guessIndex($('guess').value, session.state);
    const word = session.model.guesses[id];
    applyGuess(word, session.host ? session.host.feedback(word) : encode(notes));
    if (session.kind === 'race') botMove();
  } catch (error) {
    const readings = error.conflict?.nearest.map(code => decode(code, notes.length).map(n => marks[n]).join(' / '));
    message('form-error', error.message + (readings?.length ? ` Nearby patterns: ${readings.join('; ')}.` : ''));
  }
});
$('analyze').addEventListener('click', () => {
  if (review) render();
  else if (task) {
    stopAnalysis();
    $('analysis-status').textContent = 'Analysis cancelled.';
    $('analyze').textContent = 'Analyze';
  } else {
    allowAnalysis = true;
    save();
    startAnalysis();
  }
});
$('objective').addEventListener('change', () => {
  if (review) showReview();
  else if (activeAnalysis(session.kind)) startAnalysis();
});
$('use-opener').addEventListener('click', () => {
  if (!recommendation || $('guess-form').hidden) return;
  $('guess').value = recommendation.word;
  $('guess').focus();
  drawEditor();
});
$('undo').addEventListener('click', () => {
  session.state = session.model.replay(session.state.history.slice(0, -1));
  clearInput();
  save();
  render();
});
$('bot-step').addEventListener('click', botMove);
$('bot-cancel').addEventListener('click', () => {
  botTask?.terminate();
  botTask = undefined;
  $('bot-step').disabled = false;
  render({ analyze: false });
  if (session.kind === 'race') $('bot-status').textContent = 'Bot analysis cancelled.';
});
$('reveal').addEventListener('click', () => {
  session.revealed = true;
  save();
  render({ analyze: false });
});
$('sound').addEventListener('click', async () => {
  try {
    audio ??= new AudioContext();
    if (!sound) await audio.resume();
    sound = !sound;
    $('sound').textContent = sound ? 'Sound on' : 'Sound off';
    $('sound').setAttribute('aria-pressed', String(sound));
  } catch {
    message('fatal', 'Audio is unavailable in this browser.');
  }
});
for (const control of document.querySelectorAll('[data-kind]')) control.addEventListener('click', async () => {
  const kind = control.dataset.kind;
  if (!session || kind === session.kind) return;
  try {
    await selectSession(newSession(session.model.pack, session.model.profile, kind,
      kind === 'manual' ? undefined : session.challenge));
  } catch (error) {
    message('fatal', error.message);
  }
});
for (const control of document.querySelectorAll('[data-close]')) {
  control.addEventListener('click', () => $(control.dataset.close).close());
}
$('source').addEventListener('change', syncSettings);
$('settings-toggle').addEventListener('click', () => {
  if (!session) return;
  ++settingsRequest;
  const p = session.model.profile;
  $('source').value = display;
  for (const [id, value] of Object.entries({ locale: p.locale, length: p.length, horizon: p.horizon,
    legality: p.mode, prior: p.prior })) $(id).value = value;
  syncSettings();
  message('settings-error');
  $('settings-dialog').showModal();
});
$('settings-form').addEventListener('submit', async event => {
  event.preventDefault();
  const dialog = $('settings-dialog');
  const request = ++settingsRequest;
  const current = () => dialog.open && request === settingsRequest;
  if (!current()) return;
  message('settings-error');
  try {
    const profile = validateProfile({ locale: $('locale').value, length: +$('length').value,
      horizon: +$('horizon').value, mode: $('legality').value, prior: $('prior').value });
    const source = $('source').value;
    const kind = session.kind;
    const pack = source === 'custom' ? customPack : source === 'tiny' ? tinyPack() : await builtin(profile.locale, profile.length);
    if (!current()) return;
    const selected = await newSession(pack, profile, kind);
    if (!current()) return;
    await selectSession(selected, source);
    if (current()) dialog.close();
  } catch (error) {
    if (current()) message('settings-error', error.message);
  }
});
$('tools-toggle').addEventListener('click', () => {
  if (!session) return;
  $('export-challenge').disabled = !session.challenge;
  $('files-dialog').showModal();
});
$('file-input').addEventListener('change', async () => {
  const [file] = $('file-input').files;
  if (!file) return;
  try {
    if (file.size > limits.maxImportBytes) throw new Error('File limit is 2 MiB.');
    const data = await parseImport(await file.text());
    const pack = data.model?.pack ?? data.pack;
    customPack = pack;
    $('source').querySelector('[value=custom]').hidden = false;
    await selectSession(data.model ? Promise.resolve(data) : newSession(pack,
      { ...defaultProfile, locale: pack.locale, length: pack.length }, session.kind), 'custom');
    $('files-dialog').close();
  } catch (error) {
    message('file-status', error.message);
  } finally {
    $('file-input').value = '';
  }
});
$('export-pack').addEventListener('click', () => download('pack', session.model.pack));
$('export-challenge').addEventListener('click', () => download('challenge', { version: 1,
  type: 'lexifold-challenge', pack: session.model.pack, challenge: session.challenge }));
$('export-snapshot').addEventListener('click', () => download('snapshot', snapshot(session)));

try {
  const saved = localStorage.getItem(liveKey);
  if (saved) {
    const record = JSON.parse(saved);
    const previous = await restore(record);
    if (record.origin === 'tiny') display = 'tiny';
    else if (record.origin !== 'builtin') {
      customPack = previous.model.pack;
      $('source').querySelector('[value=custom]').hidden = false;
      display = 'custom';
    } else display = 'builtin';
    await selectSession(Promise.resolve(previous), display, record.allowAnalysis === true);
  }
} catch {
  message('fatal', 'The saved session could not be replayed. A new session will open.');
}
if (!session) {
  try {
    await selectSession(newSession(await builtin('en-US', 5), defaultProfile, 'solo'), 'builtin');
  } catch {
    await selectSession(newSession(tinyPack(), defaultProfile, 'solo'), 'tiny');
    message('fatal', 'The full lexicon could not load. The lab sampler is available.');
  }
}

mountExplorer();
if ('serviceWorker' in navigator && !new URL(location.href).searchParams.has('no-offline')) {
  navigator.serviceWorker.register(new URL('../sw.mjs', import.meta.url), { type: 'module' }).catch(() => {});
}
