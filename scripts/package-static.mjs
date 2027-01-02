// package-static.mjs <docs|marketing> <new-directory>: export the two static skins of one site as <new-directory>/rice-ui,
// bound to the Git commit of this checkout. packages/tokens/README.md describes the steps.
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { localGit } from './static-git.mjs';

const root = realpathSync(join(import.meta.dirname, '..'));
const pairs = { docs: ['aurora', 'docs-aqua'], marketing: ['atlas', 'graphite'] };
const [site, destination] = process.argv.slice(2);
if (process.argv.length !== 4 || !Object.hasOwn(pairs, site) || !destination?.trim() || destination.startsWith('-')) {
  throw new Error('usage: node scripts/package-static.mjs <docs|marketing> <new-directory>');
}
const parent = join(realpathSync(dirname(resolve(destination))), basename(resolve(destination)));
if (parent === root || parent.startsWith(root + sep)) throw new Error('Expected a directory outside the checkout');
const target = join(parent, 'rice-ui');

function git(...args) {
  return localGit(root, ...args);
}

function verify() {
  const head = git('rev-parse', '--verify', 'HEAD^{commit}').toString().trim();
  if (!/^[a-f0-9]{40}$/.test(head) || git('rev-parse', '--show-toplevel').toString().trimEnd() !== root) {
    throw new Error('Expected Rice UI checkout root and full HEAD');
  }
  if (git('status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none').length) {
    throw new Error('Dirty Rice UI checkout');
  }
  // Git status alone can miss assumed-unchanged files and normalized line endings.
  const producers = ['LICENSE', 'NOTICE', 'package.json', 'scripts/package-static.mjs', 'scripts/static-git.mjs', 'packages/tokens/package.json', 'packages/tokens/src'];
  const entries = git('ls-tree', '-r', '-z', head, '--', ...producers)
    .toString()
    .split('\0')
    .filter(Boolean);
  for (const entry of entries) {
    const [meta, path] = entry.split('\t');
    const file = join(root, path);
    const bytes = readFileSync(file);
    const blob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    if (realpathSync(file) !== file || blob !== meta.split(' ')[2]) throw new Error(`Producer mismatch: ${path}`);
  }
  return head;
}

const riceUiCommit = verify();
const { main } = await import('../packages/tokens/src/cli.ts');
const { staticSource } = await import('../packages/tokens/src/static-css.ts');
mkdirSync(parent, { mode: 0o700 });
const stage = mkdtempSync(join(parent, '.rice-static-'));
try {
  const skins = {};
  for (const key of pairs[site]) {
    if (main(['static', key, '--out', stage], () => {}) !== 0) throw new Error(`Failed to emit ${key}`);
    const file = `${key}.static.css`;
    const bytes = readFileSync(join(stage, file));
    const css = bytes.toString('utf8');
    if (!css.startsWith(`/*! Rice UI static skin: ${key}.`) || /<\/style|@import|url\s*\(/i.test(css)) {
      throw new Error(`Invalid offline stylesheet: ${file}`);
    }
    skins[key] = { file, ...staticSource(key), sha256: createHash('sha256').update(bytes).digest('hex') };
  }
  for (const name of ['LICENSE', 'NOTICE']) writeFileSync(join(stage, name), git('cat-file', 'blob', `${riceUiCommit}:${name}`));
  const manifest = { schemaVersion: 1, riceUiCommit, skins };
  writeFileSync(join(stage, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  if (verify() !== riceUiCommit) throw new Error('Rice UI HEAD changed');
  if (lstatSync(target, { throwIfNoEntry: false })) throw new Error('Unexpected rice-ui child');
  renameSync(stage, target);
} catch (error) {
  rmSync(stage, { recursive: true, force: true });
  throw error;
}
