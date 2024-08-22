import { access, readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { project } from './evidence-io.mjs';

const root = join(project, 'docs');
const records = await readdir(join(root, 'adr'));
const diagrams = await readdir(join(root, 'diagrams'));
const dot = diagrams.filter(name => /^\d\d-.+\.dot$/.test(name));
const adrs = records.filter(name => /^\d\d-.+\.md$/.test(name));
if (adrs.length < 12 || dot.length < 12) throw new Error('Documentation coverage is incomplete.');
for (const file of dot) {
  const source = join(root, 'diagrams', file);
  const out = source.replace(/\.dot$/, '.svg');
  if (process.argv.includes('--render')) execFileSync('dot', ['-Tsvg', source, '-o', out]);
  if (!(await readFile(out, 'utf8')).includes('<svg ')) throw new Error(`Invalid diagram ${file}`);
}
const files = [join(project, 'README.md'), ...['architecture', 'solver', 'formats', 'corpus', 'walkthroughs', 'runbook',
  'benchmark', 'status'].map(name => join(root, name + '.md')),
...records.map(file => join(root, 'adr', file))];
for (const file of files) {
  const markdown = await readFile(file, 'utf8');
  if (markdown.includes('\u2014')) throw new Error(`Unsupported punctuation in ${file}`);
  for (const match of markdown.matchAll(/\]\(([^)\s]+)\)/g)) {
    const link = match[1].split('#')[0];
    if (link && !/^[a-z]+:/i.test(link)) await access(resolve(dirname(file), link));
  }
}
console.log(`Validated ${files.length} documents, ${adrs.length} ADRs and ${dot.length} editable and rendered diagrams`);
