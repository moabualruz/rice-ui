import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const publicRegistry = 'https://registry.npmjs.org/';
// A private registry is recognised by the Nexus repository layout, never by a host literal: its address belongs to the environment.
const privateRegistryPrefix = /^https?:\/\/[^/]+\/repository\/npm-(?:group|hosted)\//;
const dependencyFields = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

export function normalizeLock(lock) {
  if (lock.lockfileVersion !== 3 || !lock.packages) throw new Error('portable-lock: expected npm lockfile version 3');
  const remoteSpecs = new Set();
  for (const entry of Object.values(lock.packages)) {
    for (const field of dependencyFields) {
      for (const spec of Object.values(entry[field] ?? {})) {
        if (typeof spec === 'string' && /^https?:\/\//.test(spec)) remoteSpecs.add(spec);
      }
    }
  }
  let changed = 0;
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (typeof entry.resolved !== 'string' || entry.link || remoteSpecs.has(entry.resolved) || /^https?:\/\//.test(entry.version ?? '')) continue;
    const prefix = entry.resolved.startsWith(publicRegistry) ? publicRegistry : entry.resolved.match(privateRegistryPrefix)?.[0];
    if (!prefix) continue;
    const packageName = path.split('node_modules/').at(-1);
    const privatePackage =
      packageName.startsWith('@moabualruz/') || entry.name?.startsWith('@moabualruz/') || decodeURIComponent(entry.resolved.slice(prefix.length)).startsWith('@moabualruz/');
    if (privatePackage) {
      if (prefix === publicRegistry) throw new Error('portable-lock: private @moabualruz package incorrectly resolves from the public registry');
      continue;
    }
    if (prefix === publicRegistry) continue;
    const next = publicRegistry + entry.resolved.slice(prefix.length);
    if (!next.endsWith('.tgz') || new URL(next).username || new URL(next).password) throw new Error('portable-lock: invalid registry tarball URL');
    entry.resolved = next;
    changed += 1;
  }
  return changed;
}

export function portableLock(path, check = false) {
  const before = readFileSync(path, 'utf8');
  const lock = JSON.parse(before);
  const changed = normalizeLock(lock);
  if (check && changed) throw new Error(`portable-lock: ${path} has ${changed} noncanonical registry entries`);
  if (!check && changed) writeFileSync(path, `${JSON.stringify(lock, null, 2)}\n`);
  return changed;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const paths = process.argv.slice(2).filter((argument) => argument !== '--check');
  if (!paths.length) throw new Error('portable-lock: provide at least one package-lock.json');
  for (const path of paths) console.log(`portable-lock: ${path}: ${portableLock(path, check)} rewritten registry entries`);
}
