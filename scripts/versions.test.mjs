import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
