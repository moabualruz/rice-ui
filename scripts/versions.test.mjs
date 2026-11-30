import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkLockstep, PUBLISHED, setVersion } from './versions-lib.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// A scratch copy of just the package.json files, so the tests never touch the real ones.
function scratch() {
  const dir = mkdtempSync(join(tmpdir(), 'rice-ui-versions-'));
  for (const rel of [...PUBLISHED.map((p) => p.dir), 'apps/native-playground', 'apps/desktop']) {
    mkdirSync(join(dir, rel), { recursive: true });
    cpSync(join(repo, rel, 'package.json'), join(dir, rel, 'package.json'));
  }
  return dir;
}
const read = (dir, rel) => JSON.parse(readFileSync(join(dir, rel, 'package.json'), 'utf8'));

// A scratch copy that also carries the component manifest, the entry files and the generated bundle.
function scratchWithManifest() {
  const dir = scratch();
  for (const rel of ['packages/web/manifest/components', 'manifest/components', 'packages/web/src/manifest']) {
    mkdirSync(join(dir, rel), { recursive: true });
    cpSync(join(repo, rel), join(dir, rel), { recursive: true });
  }
  return dir;
}

test('the repository is in lockstep: four equal versions and exact sibling dependencies', () => {
  assert.deepEqual(checkLockstep(repo), []);
});

test('setVersion moves all four packages and every sibling dependency, and the result is in lockstep', () => {
  const dir = scratch();
  try {
    const changed = setVersion(dir, '9.9.9');
    assert.ok(changed.length >= 5, `changed ${changed.length} files`);
    for (const p of PUBLISHED) assert.equal(read(dir, p.dir).version, '9.9.9', p.name);
    assert.equal(read(dir, 'packages/web').dependencies['@moabualruz/rice-ui-tokens'], '9.9.9');
    assert.equal(read(dir, 'packages/native').dependencies['@moabualruz/rice-ui-tokens'], '9.9.9');
    assert.equal(read(dir, 'apps/native-playground').dependencies['@moabualruz/rice-ui-native'], '9.9.9');
    assert.deepEqual(checkLockstep(dir), []);
    assert.deepEqual(setVersion(dir, '9.9.9'), [], 'a second run changes nothing');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('template dependencies move with the package release and loose pins fail', () => {
  const dir = scratch();
  try {
    const template = join(dir, 'templates/expo-app');
    mkdirSync(template, { recursive: true });
    writeFileSync(join(template, 'package.json'), JSON.stringify({ dependencies: { '@moabualruz/rice-ui-core': '^0.0.1' } }));
    assert.match(checkLockstep(dir).join('\n'), /templates.*exact version/);
    setVersion(dir, '9.9.9');
    assert.equal(read(dir, 'templates/expo-app').dependencies['@moabualruz/rice-ui-core'], '9.9.9');
    assert.deepEqual(checkLockstep(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('negative control: a version mismatch and a loose sibling dependency both fail', () => {
  const dir = scratch();
  try {
    const f = join(dir, 'packages/core/package.json');
    const j = JSON.parse(readFileSync(f, 'utf8'));
    j.version = '0.0.2';
    writeFileSync(f, JSON.stringify(j));
    assert.match(checkLockstep(dir).join('\n'), /not in lockstep/);
    setVersion(dir, '0.0.1');
    const w = join(dir, 'packages/web/package.json');
    const jw = JSON.parse(readFileSync(w, 'utf8'));
    jw.dependencies['@moabualruz/rice-ui-tokens'] = '^0.0.1';
    writeFileSync(w, JSON.stringify(jw));
    assert.match(checkLockstep(dir).join('\n'), /dependencies\.@moabualruz\/rice-ui-tokens is "\^0\.0\.1", expected the exact version 0\.0\.1/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a version that is not semver is refused', () => {
  const dir = scratch();
  try {
    assert.throws(() => setVersion(dir, 'latest'), /not a semantic version/);
    assert.throws(() => setVersion(dir, '1.0'), /not a semantic version/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('setVersion also moves the base library version recorded in every manifest entry and in the bundle', () => {
  const dir = scratchWithManifest();
  try {
    const entries = (rel) =>
      readdirSync(join(dir, rel)).flatMap((n) => {
        const json = JSON.parse(readFileSync(join(dir, rel, n), 'utf8'));
        return json.implementations ? Object.values(json.implementations) : [json];
      });
    const all = () => [...entries('packages/web/manifest/components'), ...entries('manifest/components')];
    const own = (entry) => (entry.base ?? []).filter((b) => b.name.startsWith('@moabualruz/rice-ui-'));
    const before = all().flatMap(own);
    assert.ok(before.length >= 24, `entries naming a rice-ui package as base: ${before.length}`);
    const changed = setVersion(dir, '9.9.9');
    assert.ok(changed.some((f) => f.endsWith('CountText.json')) || changed.length > 5);
    for (const b of all().flatMap(own)) assert.equal(b.version, '9.9.9', b.name);
    const bundle = JSON.parse(readFileSync(join(dir, 'packages/web/src/manifest/components.json'), 'utf8'));
    for (const b of bundle.components.flatMap(own)) assert.equal(b.version, '9.9.9', b.name);
    assert.deepEqual(checkLockstep(dir), []);
    assert.deepEqual(setVersion(dir, '9.9.9'), [], 'a second run changes nothing');
    // Only the version moved: every other base record and the formatting are as they were.
    const entry = JSON.parse(readFileSync(join(dir, 'manifest/components/Menu.json'), 'utf8')).implementations['@moabualruz/rice-ui-native'];
    assert.equal(entry.base[0].name, 'react-native');
    assert.equal(entry.base[0].version, '0.86.3');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('negative control: a stale base version in an entry or in the bundle is reported', () => {
  const dir = scratchWithManifest();
  try {
    const file = join(dir, 'manifest/components/CountText.json');
    const json = JSON.parse(readFileSync(file, 'utf8'));
    const own = json.implementations['@moabualruz/rice-ui-native'].base.find((b) => b.name === '@moabualruz/rice-ui-core');
    assert.ok(own, 'native CountText names the core package as a base');
    own.version = '0.0.1';
    writeFileSync(file, JSON.stringify(json, null, 2));
    assert.match(checkLockstep(dir).join('\n'), /CountText.json: CountText records base @moabualruz\/rice-ui-core@0\.0\.1, expected /);
    const bundleFile = join(dir, 'packages/web/src/manifest/components.json');
    const bundle = JSON.parse(readFileSync(bundleFile, 'utf8'));
    for (const c of bundle.components.filter((c) => c.name === 'CountText' && c.package === '@moabualruz/rice-ui-native'))
      c.base.find((b) => b.name === '@moabualruz/rice-ui-core').version = '0.0.1';
    writeFileSync(bundleFile, JSON.stringify(bundle, null, 2));
    assert.equal(checkLockstep(dir).filter((p) => p.includes('records base')).length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
