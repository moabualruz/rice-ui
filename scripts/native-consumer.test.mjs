import assert from 'node:assert/strict';
import childProcess, { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs, { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { generateNativeConsumer, nativeConsumerInputs, validateNativeLock, verifyNativeConsumer } from './native-consumer.mjs';
import { normalizeLock } from './portable-lock.mjs';
import { PUBLISHED } from './versions-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const template = JSON.parse(readFileSync(join(root, 'templates/expo-app/package.json'), 'utf8'));
const names = ['core', 'native', 'tokens'].map((name) => `@moabualruz/rice-ui-${name}`);
const currentVersion = template.dependencies[names[0]];
const sha = (bytes, algorithm = 'sha256') =>
  createHash(algorithm)
    .update(bytes)
    .digest(algorithm === 'sha512' ? 'base64' : 'hex');

// Every fixture directory (with its tarballs) is removed when the file finishes, so a persistent runner does not accumulate them.
const scratch = [];
after(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true });
});
const scratchDir = (prefix) => {
  const dir = fs.realpathSync(mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), prefix)));
  scratch.push(dir);
  return dir;
};

function fixture(artifactVersion = currentVersion) {
  const dir = scratchDir('rice-ui-native-consumer-');
  for (const relative of ['templates/expo-app', ...PUBLISHED.map((entry) => entry.dir)]) {
    mkdirSync(join(dir, relative), { recursive: true });
    copyFileSync(join(root, relative, 'package.json'), join(dir, relative, 'package.json'));
  }
  const pack = join(dir, 'pack');
  mkdirSync(pack);
  const packages = names.map((name) => {
    const packageDir = join(dir, name.split('/').at(-1));
    mkdirSync(join(packageDir, 'package'), { recursive: true });
    writeFileSync(join(packageDir, 'package/package.json'), JSON.stringify({ name, version: artifactVersion }));
    const filename = `${name.split('/').at(-1)}-${artifactVersion}.tgz`;
    const tar = spawnSync('tar', ['-czf', join(pack, filename), '-C', packageDir, 'package'], { encoding: 'utf8' });
    assert.equal(tar.status, 0, tar.stderr);
    const bytes = readFileSync(join(pack, filename));
    return { name, version: artifactVersion, filename, sha256: sha(bytes), integrity: `sha512-${sha(bytes, 'sha512')}` };
  });
  writeFileSync(join(pack, 'pack-report.json'), JSON.stringify({ packages }));
  return { dir, pack, packages };
}

function standalone() {
  const artifacts = names.map((name) => ({
    name,
    version: currentVersion,
    path: `artifacts/${name.split('/').at(-1)}-${currentVersion}.tgz`,
    sha256: sha('fixture'),
    integrity: `sha512-${sha('fixture', 'sha512')}`,
  }));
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

function consumerFixture(input = standalone()) {
  const dir = scratchDir('rice-ui-relocated-consumer-');
  const { pkg, lock, artifacts } = input;
  mkdirSync(join(dir, 'artifacts'));
  for (const artifact of artifacts) writeFileSync(join(dir, artifact.path), 'fixture');
  writeFileSync(join(dir, '.npmrc'), 'replace-registry-host=npmjs\nignore-scripts=true\nstrict-peer-deps=true\nlegacy-peer-deps=false\nforce=false\n');
  const manifest = {
    formatVersion: 1,
    install: { scripts: false, strictPeers: true, workspaces: false },
    artifacts,
    source: { template: 'templates/expo-app/package.json', templateSha256: sha(readFileSync(join(root, 'templates/expo-app/package.json'))) },
  };
  const save = () => {
    writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
    writeFileSync(join(dir, 'package-lock.json'), JSON.stringify(lock));
    manifest.files = Object.fromEntries(
      ['package.json', 'package-lock.json', '.npmrc', ...artifacts.map((artifact) => artifact.path)].map((path) => [path, sha(readFileSync(join(dir, path)))]),
    );
    writeFileSync(join(dir, 'consumer-manifest.json'), JSON.stringify(manifest));
  };
  save();
  return { dir, pkg, lock, artifacts, manifest, save };
}

test('producer activation accepts only the current approved family and template version', () => {
  const { dir, pack } = fixture();
  const input = nativeConsumerInputs(pack, dir);
  assert.equal(currentVersion, JSON.parse(readFileSync(join(root, PUBLISHED[0].dir, 'package.json'), 'utf8')).version);
  assert.deepEqual(
    input.artifacts.map((artifact) => artifact.version),
    names.map(() => currentVersion),
  );
  assert.deepEqual(
    verifyNativeConsumer(consumerFixture().dir).artifacts.map((artifact) => artifact.version),
    names.map(() => currentVersion),
  );
});

for (const artifactVersion of ['1.0.0', `${currentVersion}-rc.1`]) {
  test(`producer activation refuses noncurrent ${artifactVersion} artifacts with valid byte declarations`, () => {
    const { dir, pack } = fixture(artifactVersion);
    assert.throws(() => nativeConsumerInputs(pack, dir), /invalid approved/);
  });
}

for (const [label, relative, change] of [
  [
    'family version',
    'packages/core',
    (pkg) => {
      pkg.version = '0.0.0';
    },
  ],
  [
    'template private pin',
    'templates/expo-app',
    (pkg) => {
      pkg.dependencies[names[0]] = '0.0.0';
    },
  ],
  [
    'family sibling pin',
    'packages/native',
    (pkg) => {
      pkg.dependencies[names[0]] = '0.0.0';
    },
  ],
]) {
  test(`producer activation refuses drifted ${label} metadata`, () => {
    const { dir, pack } = fixture();
    const path = join(dir, relative, 'package.json');
    const pkg = JSON.parse(readFileSync(path, 'utf8'));
    change(pkg);
    writeFileSync(path, JSON.stringify(pkg));
    assert.throws(() => nativeConsumerInputs(pack, dir), /lockstep/);
  });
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
  const foreign = fixture();
  writeFileSync(join(foreign.dir, 'templates/expo-app/package.json'), JSON.stringify({ ...template, workspaces: ['apps/*'] }));
  assert.throws(() => nativeConsumerInputs(foreign.pack, foreign.dir), /approved standalone/);
});

test('consumer checksum verification is relocatable and rejects root-workspace seeds', () => {
  const { dir, lock, manifest, save } = consumerFixture();
  assert.deepEqual(verifyNativeConsumer(dir), manifest);
  lock.packages['apps/desktop'] = { version: '0.0.0' };
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify(lock));
  assert.throws(() => verifyNativeConsumer(dir), /checksum mismatch/);
  save();
  assert.throws(() => verifyNativeConsumer(dir), /workspace contamination/);
});

test('portable adoption rejects unsafe replacement modes and host-bound config even with valid checksums', () => {
  const { dir, save } = consumerFixture();
  const config = readFileSync(join(dir, '.npmrc'), 'utf8');
  assert.doesNotThrow(() => verifyNativeConsumer(dir));
  for (const invalid of [
    config.replace('=npmjs', '=always'),
    config.replace('=npmjs', '=never'),
    `${config}registry=http://192.0.2.10:8081/repository/npm-group/\n`,
    `${config}@moabualruz:registry=http://192.0.2.10:8081/repository/npm-group/\n`,
  ]) {
    writeFileSync(join(dir, '.npmrc'), invalid);
    save();
    assert.throws(() => verifyNativeConsumer(dir), /portable npm configuration/);
  }
});

function changeConsumerPin(consumer, name, version) {
  const field = name in consumer.pkg.dependencies ? 'dependencies' : 'devDependencies';
  consumer.pkg[field][name] = version;
  consumer.lock.packages[''][field][name] = version;
  const entry = consumer.lock.packages[`node_modules/${name}`];
  entry.version = version;
  entry.resolved = `https://registry.npmjs.org/${name}/-/${name.split('/').at(-1)}-${version}.tgz`;
  if (name in consumer.pkg.overrides) consumer.pkg.overrides[name] = version;
}

for (const [label, mutate, pattern] of [
  [
    'false artifact SHA256',
    (consumer) => {
      consumer.artifacts[0].sha256 = '0'.repeat(64);
    },
    /artifact checksum mismatch/,
  ],
  [
    'coordinated false artifact and lock SHA512',
    (consumer) => {
      consumer.artifacts[0].integrity = 'sha512-YQ==';
      consumer.lock.packages[`node_modules/${names[0]}`].integrity = 'sha512-YQ==';
    },
    /artifact checksum mismatch/,
  ],
  [
    'changed artifact bytes with refreshed file checksum only',
    (consumer) => {
      writeFileSync(join(consumer.dir, consumer.artifacts[0].path), 'changed fixture');
    },
    /artifact checksum mismatch/,
  ],
  ['coordinated Expo pin drift', (consumer) => changeConsumerPin(consumer, 'expo', '57.0.28'), /approved template/],
  ['coordinated React pin drift', (consumer) => changeConsumerPin(consumer, 'react', '19.2.4'), /approved template/],
  ['coordinated React Native pin drift', (consumer) => changeConsumerPin(consumer, 'react-native', '0.86.4'), /approved template/],
  ['coordinated companion pin drift', (consumer) => changeConsumerPin(consumer, 'typescript', '5.9.4'), /approved template/],
  [
    'unapproved override',
    (consumer) => {
      consumer.pkg.overrides['react-dom'] = '19.2.4';
    },
    /approved template/,
  ],
  [
    'false template provenance hash',
    (consumer) => {
      consumer.manifest.source.templateSha256 = '0'.repeat(64);
    },
    /approved template/,
  ],
  [
    'foreign template provenance path',
    (consumer) => {
      consumer.manifest.source.template = 'apps/desktop/package.json';
    },
    /approved template/,
  ],
  [
    'coordinated private artifact version drift',
    (consumer) => {
      consumer.artifacts[0].version = '0.0.0';
      consumer.lock.packages[`node_modules/${names[0]}`].version = '0.0.0';
    },
    /approved consumer artifacts/,
  ],
]) {
  test(`adoption trust guard rejects ${label}`, () => {
    const consumer = consumerFixture();
    mutate(consumer);
    consumer.save();
    assert.throws(() => verifyNativeConsumer(consumer.dir), pattern);
  });
}

test('relocated verification does not read the original pack report', (context) => {
  const { dir } = consumerFixture();
  const original = fs.readFileSync;
  context.mock.method(fs, 'readFileSync', (path, ...args) => {
    assert.equal(String(path).includes('pack-report.json'), false);
    return original(path, ...args);
  });
  syncBuiltinESMExports();
  context.after(() => {
    context.mock.restoreAll();
    syncBuiltinESMExports();
  });
  assert.doesNotThrow(() => verifyNativeConsumer(dir));
});

test('seeded generation migrates legacy npm config while retaining approved package and lock', (context) => {
  const { pack, packages } = fixture();
  const input = standalone();
  for (const artifact of input.artifacts) {
    const entry = packages.find((candidate) => candidate.name === artifact.name);
    artifact.sha256 = entry.sha256;
    artifact.integrity = entry.integrity;
    input.lock.packages[`node_modules/${artifact.name}`].integrity = entry.integrity;
  }
  const seed = consumerFixture(input);
  for (const artifact of seed.artifacts) copyFileSync(join(pack, artifact.path.slice('artifacts/'.length)), join(seed.dir, artifact.path));
  writeFileSync(join(seed.dir, '.npmrc'), readFileSync(join(seed.dir, '.npmrc'), 'utf8').replace('=npmjs', '=always'));
  seed.save();
  const calls = [];
  const original = childProcess.spawnSync;
  context.mock.method(childProcess, 'spawnSync', (command, args, options) => {
    if (command !== 'npm') return original(command, args, options);
    calls.push(args);
    return { status: 0, stdout: args[0] === '--version' ? '11.16.0\n' : '', stderr: '' };
  });
  syncBuiltinESMExports();
  context.after(() => {
    context.mock.restoreAll();
    syncBuiltinESMExports();
  });
  const target = join(seed.dir, 'regenerated');
  const result = generateNativeConsumer(pack, target, seed.dir);
  assert.deepEqual(JSON.parse(readFileSync(join(target, 'package.json'), 'utf8')), seed.pkg);
  assert.deepEqual(JSON.parse(readFileSync(join(target, 'package-lock.json'), 'utf8')), seed.lock);
  assert.deepEqual(verifyNativeConsumer(target), result);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].includes('--ignore-scripts'), true);
  assert.equal(calls[1].includes('--strict-peer-deps'), true);
});

test('the native producer normalizer preserves file/git/intentional remote specs and exact integrity', () => {
  const lock = JSON.parse(readFileSync(new URL('./fixtures/native-consumer/registry-semantics.lock.json', import.meta.url), 'utf8'));
  const expected = structuredClone(lock);
  for (const path of ['node_modules/public-package', 'node_modules/alias', 'node_modules/@moabualruz/rice-ui-native/node_modules/nested-public']) {
    expected.packages[path].resolved = expected.packages[path].resolved.replace(/^http:\/\/[^/]+\/repository\/npm-(group|hosted)\//, 'https://registry.npmjs.org/');
  }
  assert.equal(normalizeLock(lock), 3);
  assert.deepEqual(lock, expected);
  assert.equal(normalizeLock(lock), 0);
  for (const name of names) {
    assert.equal(lock.packages[`node_modules/${name}`].resolved, lock.packages[''].dependencies[name]);
    assert.equal(lock.packages[`node_modules/${name}`].version, expected.packages[`node_modules/${name}`].version);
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
      lock.packages['node_modules/react'].resolved = 'http://192.0.2.10:8081/repository/npm-group/react/-/react-19.2.3.tgz';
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
