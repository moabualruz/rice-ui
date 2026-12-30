import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { vendorTemplate, verifyTemplate } from './vendor-template.mjs';

const templateVersion = JSON.parse(readFileSync(new URL('../templates/expo-app/package.json', import.meta.url), 'utf8')).dependencies['@moabualruz/rice-ui-core'];

function fixture(t, version = templateVersion) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'rice-ui-template-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'templates', 'expo-app');
  mkdirSync(join(source, '.maestro'), { recursive: true });
  writeFileSync(join(source, 'package.json'), JSON.stringify({ dependencies: { '@moabualruz/rice-ui-core': version, '@moabualruz/rice-ui-native': version } }));
  writeFileSync(join(source, '.maestro', 'smoke.yaml'), 'appId: test\n');
  writeFileSync(join(source, 'App.tsx'), 'export const app = true;\n');
  return { root, source, target: join(root, 'consumer') };
}

test('vendoring binds exact tag and every file including dot directories', (t) => {
  const { root, target } = fixture(t);
  const lock = vendorTemplate('expo-app', target, root);
  assert.equal(lock.tag, `rice-ui-v${templateVersion}`);
  assert.equal(Object.keys(lock.files).length, 3);
  assert.match(lock.files['.maestro/smoke.yaml'], /^[a-f0-9]{64}$/);
  assert.deepEqual(verifyTemplate(target), lock);
});

test('vendoring follows a later manifest version without a release literal', (t) => {
  const version = '9.8.7';
  const { root, target } = fixture(t, version);
  assert.equal(vendorTemplate('expo-app', target, root).tag, `rice-ui-v${version}`);
});

test('Tauri package assertion follows manifest pins and installed tarball versions', (t) => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'rice-ui-tauri-version-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(new URL('../templates/tauri-shell/', import.meta.url), root, { recursive: true });
  const manifest = join(root, 'package.json');
  const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
  const names = Object.keys(pkg.dependencies).filter((name) => name.startsWith('@moabualruz/'));
  const version = '9.8.7';
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = () => spawnSync(process.execPath, ['--test', '--test-name-pattern=standalone packages', join(root, 'test/template.test.mjs')], { encoding: 'utf8', cwd: root, env });
  const save = () => writeFileSync(manifest, JSON.stringify(pkg));
  for (const name of names) pkg.dependencies[name] = version;
  save();
  let result = run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  for (const name of names) {
    const installed = join(root, 'node_modules', name);
    mkdirSync(installed, { recursive: true });
    writeFileSync(join(installed, 'package.json'), JSON.stringify({ name, version }));
    pkg.dependencies[name] = `file:${join(root, `${name.replace('@moabualruz/', 'moabualruz-')}-${version}.tgz`)}`;
  }
  save();
  result = run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  pkg.dependencies[names[1]] = pkg.dependencies[names[1]].replace(`${version}.tgz`, '9.8.6.tgz');
  save();
  result = run();
  assert.equal(result.status, 1, `mismatched tarball version must fail: ${result.stdout}${result.stderr}`);
  pkg.dependencies[names[1]] = pkg.dependencies[names[1]].replace('9.8.6.tgz', `${version}.tgz`);
  writeFileSync(join(root, 'node_modules', names[1], 'package.json'), JSON.stringify({ name: names[1], version: '9.8.6' }));
  save();
  assert.equal(run().status, 1, 'mismatched installed version must fail');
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

test('native playground reuses the canonical with-ios-scene-lifecycle plugin', () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const playgroundDir = join(repoRoot, 'apps', 'native-playground');
  const appConfig = JSON.parse(readFileSync(join(playgroundDir, 'app.json'), 'utf8'));
  const expectedRef = '../../templates/expo-app/plugins/with-ios-scene-lifecycle.js';
  assert.ok(appConfig.expo.plugins.includes(expectedRef));
  assert.equal(existsSync(join(playgroundDir, 'plugins', 'with-ios-scene-lifecycle.js')), false);
  const pluginPath = resolve(playgroundDir, expectedRef);
  assert.equal(existsSync(pluginPath), true);
  assert.match(readFileSync(pluginPath, 'utf8'), /module\.exports\s*=/);
});

test('expo-app auth forwards discovery prompt_values_supported to keycloakRequest', () => {
  const source = readFileSync(new URL('../templates/expo-app/auth.ts', import.meta.url), 'utf8');
  assert.match(source, /discovery\.discoveryDocument\?\.prompt_values_supported/);
  assert.match(source, /prompt_values_supported:\s*prompts/);
});
