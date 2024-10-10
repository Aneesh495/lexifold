import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const project = fileURLToPath(new URL('..', import.meta.url));
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const json = value => JSON.stringify(value) + '\n';

export async function atomic(file, bytes) {
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, bytes, { flag: 'wx' });
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
}

export async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

export async function sourceIdentity() {
  const paths = ['package.json', 'package-lock.json', 'Makefile', 'data/manifest.json',
    '.github/workflows/check.yml', '.github/workflows/pages.yml'];
  for (const dir of ['src', 'tools', 'web', 'test']) {
    for (const entry of await readdir(join(project, dir), { withFileTypes: true })) {
      if (entry.isFile()) paths.push(`${dir}/${entry.name}`);
    }
  }
  const hashes = {};
  for (const path of paths.sort()) hashes[path] = sha(await readFile(join(project, path)));
  return { sha256: sha(json(hashes)), paths: hashes };
}

export function revision() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: project, encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

export function local(value) {
  return resolve(value);
}
