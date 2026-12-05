import { decode, marks } from '../src/feedback.mjs';

const glyphs = ['·', '↔', '✓'];

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function pathText(code, length) {
  return decode(code, length).map(tile => marks[tile]).join(', ');
}

function outcomeCount(branch) {
  if (typeof branch === 'string') return { win: Number(branch === 'W'), fail: Number(branch === 'L') };
  return branch.b.reduce((result, [, next]) => {
    const child = outcomeCount(next);
    result.win += child.win;
    result.fail += child.fail;
    return result;
  }, { win: 0, fail: 0 });
}

export function mountExplorer() {
  const load = document.getElementById('load-proof');
  const panel = document.getElementById('proof-view');
  load.addEventListener('click', async () => {
    load.disabled = true;
    try {
      const response = await fetch(new URL('../evidence/proof.json', import.meta.url));
      if (!response.ok) throw new Error('Proof evidence is unavailable. Run the local evidence export.');
      const proof = await response.json();
      const select = element('select');
      select.id = 'proof-selection';
      for (const [index, entry] of proof.entries.entries()) {
        const option = element('option', entry.title);
        option.value = index;
        select.append(option);
      }
      const label = element('label', 'Certified policy ');
      label.htmlFor = select.id;
      const story = element('p');
      const pathLabel = element('p');
      const title = element('h3');
      title.tabIndex = -1;
      const controls = element('div');
      const home = element('button', 'Reset path');
      home.type = 'button';
      home.className = 'button outline';
      const back = element('button', 'Back one branch');
      back.type = 'button';
      back.className = home.className;
      let path = [];
      function draw() {
        const entry = proof.entries[+select.value];
        story.textContent = entry.detail;
        let branch = entry.tree;
        for (const code of path) branch = branch.b.find(([edge]) => edge === code)[1];
        pathLabel.textContent = path.length
          ? path.map(code => decode(code, entry.length).map(tile => glyphs[tile]).join(' ')).join(' / ')
          : 'Root';
        controls.replaceChildren();
        home.disabled = back.disabled = path.length === 0;
        if (!branch) title.textContent = 'Infeasible at this horizon';
        else if (typeof branch === 'string') title.textContent = branch === 'W' ? 'Solved leaf' : 'Guess budget exhausted';
        else {
          const counts = outcomeCount(branch);
          title.textContent = `Guess ${branch.g.toUpperCase()} · ${counts.win + counts.fail} answers at this node`;
          for (const [code, child] of branch.b) {
            const count = outcomeCount(child);
            const button = element('button', `${decode(code, entry.length).map(tile => glyphs[tile]).join(' ')} · ${count.win + count.fail}`);
            button.type = 'button';
            button.className = 'button outline';
            button.setAttribute('aria-label', `${pathText(code, entry.length)}. ${count.win + count.fail} answers.`);
            button.addEventListener('click', () => {
              path.push(code);
              draw();
              title.focus();
            });
            controls.append(button);
          }
        }
      }
      const reset = () => {
        path = [];
        draw();
      };
      select.addEventListener('change', reset);
      home.addEventListener('click', reset);
      back.addEventListener('click', () => {
        path.pop();
        draw();
      });
      panel.replaceChildren(label, select, story, pathLabel, title, home, back, controls);
      panel.hidden = false;
      load.hidden = true;
      draw();
      select.focus();
    } catch (error) {
      panel.replaceChildren(element('p', error.message));
      panel.hidden = false;
      load.disabled = false;
    }
  });
}
