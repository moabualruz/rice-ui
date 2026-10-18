import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { nativeConsumerInputs, validateNativeLock, verifyNativeConsumer } from './native-consumer.mjs';
import { normalizeLock } from './portable-lock.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const template = JSON.parse(readFileSync(join(root, 'templates/expo-app/package.json'), 'utf8'));
const names = ['core', 'native', 'tokens'].map((name) => `@moabualruz/rice-ui-${name}`);
const sha = (bytes, algorithm = 'sha256') =>
  createHash(algorithm)
    .update(bytes)
    .digest(algorithm === 'sha512' ? 'base64' : 'hex');

function fixture() {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'rice-ui-native-consumer-'));
  mkdirSync(join(dir, 'templates/expo-app'), { recursive: true });
  copyFileSync(join(root, 'templates/expo-app/package.json'), join(dir, 'templates/expo-app/package.json'));
  const pack = join(dir, 'pack');
  mkdirSync(pack);
  const packages = names.map((name) => {
    const packageDir = join(dir, name.split('/').at(-1));
    mkdirSync(join(packageDir, 'package'), { recursive: true });
    writeFileSync(join(packageDir, 'package/package.json'), JSON.stringify({ name, version: '1.0.0' }));
    const filename = `${name.split('/').at(-1)}-1.0.0.tgz`;
    const tar = spawnSync('tar', ['-czf', join(pack, filename), '-C', packageDir, 'package'], { encoding: 'utf8' });
    assert.equal(tar.status, 0, tar.stderr);
    const bytes = readFileSync(join(pack, filename));
    return { name, version: '1.0.0', filename, sha256: sha(bytes), integrity: `sha512-${sha(bytes, 'sha512')}` };
  });
  writeFileSync(join(pack, 'pack-report.json'), JSON.stringify({ packages }));
  return { dir, pack, packages };
}

function standalone() {
  const artifacts = names.map((name) => ({ name, version: '1.0.0', path: `artifacts/${name.split('/').at(-1)}-1.0.0.tgz`, integrity: 'sha512-YQ==' }));
  const pkg = structuredClone(template);
  delete pkg.scripts;
  for (const artifact of artifacts) {
    pkg.dependencies[artifact.name] = `file:${artifact.path}`;
    pkg.overrides[artifact.name] = `file:${artifact.path}`;
  }
  const packages = { '': { name: pkg.name, version: pkg.version, dependencies: pkg.dependencies, devDependencies: pkg.devDependencies } };
  for (const [name, version] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
    const artifact = artifacts.find((entry) => entry.name === name);
    packages[`node_modules/${name}`] = artifact
      ? { version: artifact.version, resolved: `file:${artifact.path}`, integrity: artifact.integrity }
      : { version, resolved: `https://registry.npmjs.org/${name}/-/${name.split('/').at(-1)}-${version}.tgz`, integrity: 'sha512-YQ==' };
  }
  return { pkg, artifacts, lock: { name: pkg.name, version: pkg.version, lockfileVersion: 3, packages } };
}

test('native consumer reuses the Expo template and verifies all three retained tarballs', () => {
  const { dir, pack } = fixture();
  const input = nativeConsumerInputs(pack, dir);
  assert.deepEqual(input.pkg.dependencies, standalone().pkg.dependencies);
  assert.equal(input.pkg.dependencies.expo, '57.0.27');
  assert.equal(input.pkg.dependencies.react, '19.2.3');
  assert.equal(input.pkg.dependencies['react-native'], '0.86.3');
  assert.equal(input.pkg.scripts, undefined);
  assert.equal(input.artifacts.length, 3);
  assert.equal(Object.keys(input.pkg.overrides).filter((name) => name.startsWith('@moabualruz/')).length, 3);
  assert.match(input.source.templateSha256, /^[a-f0-9]{64}$/);
});

test('changed artifact bytes, duplicate entries, and foreign template graphs fail closed', () => {
  const { dir, pack, packages } = fixture();
  writeFileSync(join(pack, packages[0].filename), 'not the reported artifact');
  assert.throws(() => nativeConsumerInputs(pack, dir), /checksum mismatch/);
  writeFileSync(join(pack, 'pack-report.json'), JSON.stringify({ packages: [...packages, packages[0]] }));
  assert.throws(() => nativeConsumerInputs(pack, dir), /invalid approved/);
  writeFileSync(join(dir, 'templates/expo-app/package.json'), JSON.stringify({ ...template, workspaces: ['apps/*'] }));
  assert.throws(() => nativeConsumerInputs(pack, dir), /approved standalone/);
});

test('consumer checksum verification is relocatable and rejects root-workspace seeds', () => {
  const { dir } = fixture();
  const { pkg, lock, artifacts } = standalone();
  mkdirSync(join(dir, 'artifacts'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify(lock));
  writeFileSync(join(dir, '.npmrc'), 'replace-registry-host=npmjs\nignore-scripts=true\nstrict-peer-deps=true\nlegacy-peer-deps=false\nforce=false\n');
  for (const artifact of artifacts) writeFileSync(join(dir, artifact.path), 'fixture');
  const files = Object.fromEntries(
    ['package.json', 'package-lock.json', '.npmrc', ...artifacts.map((artifact) => artifact.path)].map((path) => [path, sha(readFileSync(join(dir, path)))]),
  );
  const manifest = { formatVersion: 1, install: { scripts: false, strictPeers: true, workspaces: false }, artifacts, files };
  writeFileSync(join(dir, 'consumer-manifest.json'), JSON.stringify(manifest));
  assert.deepEqual(verifyNativeConsumer(dir), manifest);
  lock.packages['apps/desktop'] = { version: '0.0.0' };
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify(lock));
  assert.throws(() => verifyNativeConsumer(dir), /checksum mismatch/);
  manifest.files['package-lock.json'] = sha(readFileSync(join(dir, 'package-lock.json')));
  writeFileSync(join(dir, 'consumer-manifest.json'), JSON.stringify(manifest));
  assert.throws(() => verifyNativeConsumer(dir), /workspace contamination/);
});

test('portable adoption rejects unsafe replacement modes and host-bound config even with valid checksums', () => {
  const { dir } = fixture();
  const { pkg, lock, artifacts } = standalone();
  mkdirSync(join(dir, 'artifacts'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify(lock));
  for (const artifact of artifacts) writeFileSync(join(dir, artifact.path), 'fixture');
  const config = 'replace-registry-host=npmjs\nignore-scripts=true\nstrict-peer-deps=true\nlegacy-peer-deps=false\nforce=false\n';
  const verify = (npmrc) => {
    writeFileSync(join(dir, '.npmrc'), npmrc);
    const files = Object.fromEntries(
      ['package.json', 'package-lock.json', '.npmrc', ...artifacts.map((artifact) => artifact.path)].map((path) => [path, sha(readFileSync(join(dir, path)))]),
    );
    writeFileSync(join(dir, 'consumer-manifest.json'), JSON.stringify({ formatVersion: 1, install: { scripts: false, strictPeers: true, workspaces: false }, artifacts, files }));
    return () => verifyNativeConsumer(dir);
  };
  assert.doesNotThrow(verify(config));
  for (const invalid of [
    config.replace('=npmjs', '=always'),
    config.replace('=npmjs', '=never'),
    `${config}registry=http://100.77.52.131:8081/repository/npm-group/\n`,
    `${config}@moabualruz:registry=http://100.77.52.131:8081/repository/npm-group/\n`,
  ]) {
    assert.throws(verify(invalid), /portable npm configuration/);
  }
});

test('the native producer normalizer preserves file/git/intentional remote specs and exact integrity', () => {
  const lock = JSON.parse(readFileSync(new URL('./fixtures/native-consumer/registry-semantics.lock.json', import.meta.url), 'utf8'));
  const expected = structuredClone(lock);
  for (const path of ['node_modules/public-package', 'node_modules/alias', 'node_modules/@moabualruz/rice-ui-native/node_modules/nested-public']) {
    expected.packages[path].resolved = expected.packages[path].resolved.replace(/^http:\/\/100\.77\.52\.131:8081\/repository\/npm-(group|hosted)\//, 'https://registry.npmjs.org/');
  }
  assert.equal(normalizeLock(lock), 3);
  assert.deepEqual(lock, expected);
  assert.equal(normalizeLock(lock), 0);
  for (const name of names) {
    assert.equal(lock.packages[`node_modules/${name}`].resolved, lock.packages[''].dependencies[name]);
    assert.equal(lock.packages[`node_modules/${name}`].version, template.dependencies[name]);
  }
});

test('a standalone public-canonical lock preserves relative Rice artifacts and integrity', () => {
  const { pkg, lock, artifacts } = standalone();
  const before = JSON.stringify(lock);
  validateNativeLock(pkg, lock, artifacts);
  assert.equal(JSON.stringify(lock), before);
});

for (const [label, mutate, pattern] of [
  [
    'root workspace members',
    (lock) => {
      lock.packages['apps/desktop'] = { version: '0.0.0' };
    },
    /workspace contamination/,
  ],
  [
    'workspace symlinks',
    (lock) => {
      lock.packages['node_modules/react'].link = true;
    },
    /workspace contamination/,
  ],
  [
    'root workspace declaration',
    (lock) => {
      lock.packages[''].workspaces = ['packages/*'];
    },
    /standalone/,
  ],
  [
    'foreign root package',
    (lock) => {
      lock.name = 'rice-ui';
    },
    /root identity/,
  ],
  [
    'desktop private package',
    (lock) => {
      lock.packages['node_modules/@moabualruz/rice-ui-web'] = { version: '1.0.0' };
    },
    /unverified private/,
  ],
  [
    'absolute tarball path',
    (lock) => {
      lock.packages[`node_modules/${names[0]}`].resolved = 'file:/some/checkout/core.tgz';
    },
    /unverified private/,
  ],
  [
    'private integrity drift',
    (lock) => {
      lock.packages[`node_modules/${names[0]}`].integrity = 'sha512-Yg==';
    },
    /unverified private/,
  ],
  [
    'noncanonical public URL',
    (lock) => {
      lock.packages['node_modules/react'].resolved = 'http://100.77.52.131:8081/repository/npm-group/react/-/react-19.2.3.tgz';
    },
    /noncanonical public/,
  ],
  [
    'missing public integrity',
    (lock) => {
      delete lock.packages['node_modules/react'].integrity;
    },
    /noncanonical public/,
  ],
  [
    'React pin drift',
    (lock) => {
      lock.packages['node_modules/react'].version = '19.2.4';
    },
    /approved react pin/,
  ],
  [
    'nested React pin drift',
    (lock) => {
      lock.packages['node_modules/another/node_modules/react'] = { ...lock.packages['node_modules/react'], version: '19.2.4' };
    },
    /approved react pin/,
  ],
  [
    'missing direct SDK dependency',
    (lock) => {
      delete lock.packages['node_modules/expo'];
    },
    /missing exact/,
  ],
]) {
  test(`standalone source guard rejects ${label}`, () => {
    const { pkg, lock, artifacts } = standalone();
    mutate(lock);
    assert.throws(() => validateNativeLock(pkg, lock, artifacts), pattern);
  });
}
