// versions-lib.mjs: lockstep versioning of the four published packages (ticket rice-ui-v1/06). One version for
// @moabualruz/rice-ui-tokens, -core, -web and -native, and every dependency on a sibling (in packages and apps) is
// pinned to exactly that version. `setVersion` rewrites; `checkLockstep` reports every mismatch.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SCOPE = '@moabualruz/rice-ui-';
export const PUBLISHED = ['tokens', 'core', 'web', 'native'].map((d) => ({ dir: join('packages', d), name: `${SCOPE}${d}` }));
const DEP_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies'];
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

function manifests(root) {
  const out = [];
  for (const group of ['packages', 'apps']) {
    let names = [];
    try {
      names = readdirSync(join(root, group));
    } catch {
      continue;
    }
    for (const n of names) {
      const file = join(root, group, n, 'package.json');
      try {
        if (statSync(file).isFile()) out.push({ file, json: JSON.parse(readFileSync(file, 'utf8')) });
      } catch {}
    }
  }
  return out;
}

// checkLockstep returns the problems (empty when all four versions agree and every sibling dependency is that version).
export function checkLockstep(root) {
  const all = manifests(root);
  const problems = [];
  const versions = new Map();
  for (const p of PUBLISHED) {
    const m = all.find((x) => x.json.name === p.name);
    if (!m) {
      problems.push(`${p.name}: package.json not found under ${p.dir}`);
      continue;
    }
    versions.set(p.name, m.json.version);
    if (!SEMVER.test(m.json.version ?? '')) problems.push(`${p.name}: version ${JSON.stringify(m.json.version)} is not a semantic version`);
  }
  const distinct = new Set(versions.values());
  if (distinct.size > 1) problems.push(`the four packages are not in lockstep: ${[...versions].map(([n, v]) => `${n}@${v}`).join(', ')}`);
  const version = [...distinct][0];
  for (const { file, json } of all) {
    for (const field of DEP_FIELDS) {
      for (const [dep, spec] of Object.entries(json[field] ?? {})) {
        if (dep.startsWith(SCOPE) && spec !== version) problems.push(`${file}: ${field}.${dep} is ${JSON.stringify(spec)}, expected the exact version ${version}`);
      }
    }
  }
  return problems;
}

// setVersion writes `version` into the four packages and into every sibling dependency; returns the files changed.
export function setVersion(root, version) {
  if (!SEMVER.test(version)) throw new Error(`not a semantic version: ${version}`);
  const changed = [];
  for (const { file, json } of manifests(root)) {
    let touched = false;
    if (PUBLISHED.some((p) => p.name === json.name) && json.version !== version) {
      json.version = version;
      touched = true;
    }
    for (const field of DEP_FIELDS) {
      for (const dep of Object.keys(json[field] ?? {})) {
        if (dep.startsWith(SCOPE) && json[field][dep] !== version) {
          json[field][dep] = version;
          touched = true;
        }
      }
    }
    if (touched) {
      writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
      changed.push(file);
    }
  }
  return changed;
}
