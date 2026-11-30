// versions-lib.mjs: lockstep versioning of the published packages (ticket rice-ui-v1/06). One version for
// @moabualruz/rice-ui-tokens, -core, -web, -native and -editors, and every dependency on a sibling (in packages and apps) is
// pinned to exactly that version. A component manifest entry that names one of the four packages as a base library
// (the headless logic of a component) records the same version, in the entry files and in the generated
// components.json; `setVersion` rewrites all of it and `checkLockstep` reports every mismatch.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SCOPE = '@moabualruz/rice-ui-';
export const PUBLISHED = ['tokens', 'core', 'web', 'native', 'editors'].map((d) => ({ dir: join('packages', d), name: `${SCOPE}${d}` }));
const DEP_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies'];
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

const MANIFEST_DIR = join('packages', 'web', 'manifest', 'components');
const COMPONENTS_DIR = 'manifest/components';
const MANIFEST_BUNDLE = join('packages', 'web', 'src', 'manifest', 'components.json');

// manifestFiles lists the component manifest files with the entries each holds: one entry per file, and the generated
// bundle, which holds all of them under `components`. A missing directory or bundle is simply absent (the scratch
// copies of the tests carry only package.json files).
function manifestFiles(root) {
  const out = [];
  let names = [];
  try {
    names = readdirSync(join(root, MANIFEST_DIR)).filter((n) => n.endsWith('.json'));
  } catch {}
  for (const n of names) {
    const file = join(root, MANIFEST_DIR, n);
    const json = JSON.parse(readFileSync(file, 'utf8'));
    out.push({ file, json, entries: [json] });
  }
  // The package-neutral files (manifest/components/<Name>.json) hold one entry per package under implementations. Each view shares its base array with the file, so setVersion edits it in place.
  let neutral = [];
  try {
    neutral = readdirSync(join(root, COMPONENTS_DIR)).filter((n) => n.endsWith('.json'));
  } catch {}
  for (const n of neutral) {
    const file = join(root, COMPONENTS_DIR, n);
    const json = JSON.parse(readFileSync(file, 'utf8'));
    out.push({ file, json, entries: Object.values(json.implementations ?? {}).map((entry) => ({ name: json.name, base: entry.base })) });
  }
  try {
    const file = join(root, MANIFEST_BUNDLE);
    const json = JSON.parse(readFileSync(file, 'utf8'));
    out.push({ file, json, entries: Array.isArray(json.components) ? json.components : [] });
  } catch {}
  return out;
}

// publishedBases are the base library records of an entry that name one of the published packages.
function publishedBases(entry) {
  const names = new Set(PUBLISHED.map((p) => p.name));
  return Array.isArray(entry.base) ? entry.base.filter((b) => names.has(b.name)) : [];
}

function manifests(root) {
  const out = [];
  for (const group of ['packages', 'apps', 'templates']) {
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

// checkLockstep returns the problems (empty when all published versions agree and every sibling dependency is that version).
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
  if (distinct.size > 1) problems.push(`the published packages are not in lockstep: ${[...versions].map(([n, v]) => `${n}@${v}`).join(', ')}`);
  const version = [...distinct][0];
  for (const { file, json } of all) {
    for (const field of DEP_FIELDS) {
      for (const [dep, spec] of Object.entries(json[field] ?? {})) {
        if (dep.startsWith(SCOPE) && spec !== version) problems.push(`${file}: ${field}.${dep} is ${JSON.stringify(spec)}, expected the exact version ${version}`);
      }
    }
  }
  if (version !== undefined) {
    for (const { file, entries } of manifestFiles(root)) {
      for (const entry of entries) {
        for (const base of publishedBases(entry)) {
          if (base.version !== version) problems.push(`${file}: ${entry.name} records base ${base.name}@${base.version}, expected ${version}`);
        }
      }
    }
  }
  return problems;
}

export function lockstepVersion(root) {
  const problems = checkLockstep(root);
  if (problems.length > 0) throw new Error(`lockstep: ${problems.join('; ')}`);
  return JSON.parse(readFileSync(join(root, PUBLISHED[0].dir, 'package.json'), 'utf8')).version;
}

// setVersion writes `version` into the published packages and into every sibling dependency; returns the files changed.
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
  for (const { file, json, entries } of manifestFiles(root)) {
    let touched = false;
    for (const entry of entries) {
      for (const base of publishedBases(entry)) {
        if (base.version !== version) {
          base.version = version;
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
