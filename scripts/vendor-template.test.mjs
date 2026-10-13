import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { vendorTemplate, verifyTemplate } from './vendor-template.mjs';

function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'rice-ui-template-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'templates', 'expo-app');
  mkdirSync(join(source, '.maestro'), { recursive: true });
  writeFileSync(join(source, 'package.json'), JSON.stringify({ dependencies: { '@moabualruz/rice-ui-core': '0.4.0', '@moabualruz/rice-ui-native': '0.4.0' } }));
  writeFileSync(join(source, '.maestro', 'smoke.yaml'), 'appId: test\n');
  writeFileSync(join(source, 'App.tsx'), 'export const app = true;\n');
  return { root, source, target: join(root, 'consumer') };
}

test('vendoring binds exact tag and every file including dot directories', (t) => {
  const { root, target } = fixture(t);
  const lock = vendorTemplate('expo-app', target, root);
  assert.equal(lock.tag, 'rice-ui-v0.4.0');
  assert.equal(Object.keys(lock.files).length, 3);
  assert.match(lock.files['.maestro/smoke.yaml'], /^[a-f0-9]{64}$/);
  assert.deepEqual(verifyTemplate(target), lock);
});

test('negative control: edited and missing vendored files fail verification', (t) => {
  const { root, target } = fixture(t);
  vendorTemplate('expo-app', target, root);
  writeFileSync(join(target, 'App.tsx'), 'drift\n');
  assert.throws(() => verifyTemplate(target), /template drift: App.tsx/);
  rmSync(join(target, 'App.tsx'));
  assert.throws(() => verifyTemplate(target), { code: 'ENOENT' });
});

test('existing targets are preserved and unknown templates rejected', (t) => {
  const { root, target } = fixture(t);
  mkdirSync(target);
  writeFileSync(join(target, 'owner.txt'), 'preserved');
  assert.throws(() => vendorTemplate('expo-app', target, root), /never overwritten/);
  assert.equal(readFileSync(join(target, 'owner.txt'), 'utf8'), 'preserved');
  assert.throws(() => vendorTemplate('../escape', target, root), /unknown template/);
});

test('source and target symlinks never escape ownership', (t) => {
  const { root, source, target } = fixture(t);
  symlinkSync(join(source, 'App.tsx'), join(source, 'linked.tsx'));
  assert.throws(() => vendorTemplate('expo-app', target, root), /nonregular/);
  rmSync(join(source, 'linked.tsx'));
  vendorTemplate('expo-app', target, root);
  rmSync(join(target, 'App.tsx'));
  symlinkSync(join(source, 'App.tsx'), join(target, 'App.tsx'));
  assert.throws(() => verifyTemplate(target), /template drift/);
});

test('invalid digest and traversal in locks fail closed', (t) => {
  const { root, target } = fixture(t);
  const lock = vendorTemplate('expo-app', target, root);
  for (const files of [{ '../escape': '0'.repeat(64) }, { 'App.tsx': 'BAD' }]) {
    writeFileSync(join(target, 'rice-ui-template.lock'), JSON.stringify({ ...lock, files }));
    assert.throws(() => verifyTemplate(target), /invalid template lock entry/);
  }
});

test('CLI verify exits nonzero after changing a vendored file', (t) => {
  const { root, target } = fixture(t);
  vendorTemplate('expo-app', target, root);
  const script = join(dirname(fileURLToPath(import.meta.url)), 'vendor-template.sh');
  assert.equal(spawnSync('bash', [script, 'verify', target]).status, 0);
  writeFileSync(join(target, 'App.tsx'), 'changed\n');
  const result = spawnSync('bash', [script, 'verify', target], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /template drift/);
});
