import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { project, sha, sourceIdentity } from './evidence-io.mjs';

const output = join(project, 'dist');
const stage = join(project, `.dist-${randomUUID()}`);
const lock = join(project, '.build-lock');
const previous = join(lock, 'previous');
await mkdir(lock);
let moved = false;
try {
  await mkdir(stage);
  for (const dir of ['web', 'src', 'data', 'docs']) {
    await cp(join(project, dir), join(stage, dir), { recursive: true });
  }
  const app = await readFile(join(project, 'web', 'index.html'), 'utf8');
  const relativeLinks = prefix => app.replace(/(href|src)="\//g, (_, attr) => `${attr}="${prefix}`);
  await writeFile(join(stage, 'index.html'), relativeLinks('./'));
  await writeFile(join(stage, 'web', 'index.html'), relativeLinks('../'));
  await mkdir(join(stage, 'evidence'));
  const selectedEvidence = ['proof.json', 'summary.json'];
  const artifacts = [];
  for (const name of selectedEvidence) {
    try {
      const bytes = await readFile(join(project, 'evidence', name));
      await writeFile(join(stage, 'evidence', name), bytes);
      artifacts.push(sha(bytes));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  const { sha256 } = await sourceIdentity();
  const stamp = sha([sha256, ...artifacts].join(':')).slice(0, 16);
  const worker = join(stage, 'web', 'sw.mjs');
  await writeFile(join(stage, 'sw.mjs'), (await readFile(worker, 'utf8')).replace('__BUILD_REVISION__', stamp));
  await rm(worker);
  try {
    await rename(output, previous);
    moved = true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await rename(stage, output);
  console.log(`Built dist/ (source and evidence stamp ${stamp})`);
} catch (error) {
  if (moved) await rename(previous, output);
  throw error;
} finally {
  await rm(stage, { recursive: true, force: true });
  await rm(lock, { recursive: true, force: true });
}
