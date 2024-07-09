import { execFileSync } from 'node:child_process';
import { access, readFile, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { project, readJson, sha } from './evidence-io.mjs';

if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Lexifold requires Node.js 22 or newer.');
const source = await readJson(join(project, 'data', 'manifest.json'));
for (const [file, entry] of Object.entries(source.profiles)) {
  if (sha(await readFile(join(project, 'data', file))) !== entry.sha256) throw new Error(`Corpus hash differs: ${file}`);
}
const paths = [project, ...[process.env.LEXIFOLD_SCRATCH].filter(Boolean)];
for (const path of paths) await access(path);
const usage = execFileSync('du', ['-sk', ...paths], { encoding: 'utf8' }).trim()
  .split('\n').reduce((sum, row) => sum + Number(row.split(/\s+/)[0]) * 1024, 0);
if (usage > 5_000_000_000) throw new Error('Attributed project usage exceeds the 5 GB cap.');
const disk = await statfs(project);
const free = disk.bavail * disk.bsize;
let used;
if (process.platform === 'darwin') {
  const output = execFileSync('df', ['-k', project], { encoding: 'utf8' }).trim().split('\n').at(-1);
  used = Number(output.trim().split(/\s+/)[2]) * 1024;
  if (used > 400_000_000_000) throw new Error('Mac disk usage exceeds the 400 GB cap.');
}
if (free < 150_000_000) throw new Error('Less than 150 MB is available in the project filesystem.');
console.log(JSON.stringify({ node: process.version, packs: Object.keys(source.profiles).length,
  projectBytes: usage, freeBytes: free, ...(used === undefined ? {} : { macUsedBytes: used }) }, null, 2));
