import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { normalizeLock } from './portable-lock.mjs';

const nexus = 'http://192.0.2.10:8081/repository/npm-group/';
const dependency = (name, version = '1.0.0') => ({ version, resolved: `${nexus}${name}/-/${name}-${version}.tgz`, integrity: 'sha512-retained' });

test('normalize registry paths, not just hosts, while preserving all other fields', () => {
  const lock = { lockfileVersion: 3, packages: { '': { dependencies: { foo: '1.0.0' } }, 'node_modules/foo': dependency('foo') } };
  const before = structuredClone(lock);
  assert.equal(normalizeLock(lock), 1);
  before.packages['node_modules/foo'].resolved = 'https://registry.npmjs.org/foo/-/foo-1.0.0.tgz';
  assert.deepEqual(lock, before);
  assert.equal(normalizeLock(lock), 0);
});

test('preserve explicit remote dependencies, even when their URL looks registry-owned', () => {
  const remote = dependency('remote');
  const lock = {
    lockfileVersion: 3,
    packages: { '': { dependencies: { remote: remote.resolved, foo: '1.0.0' } }, 'node_modules/remote': remote, 'node_modules/foo': dependency('foo') },
  };
  const before = structuredClone(remote);
  assert.equal(normalizeLock(lock), 1);
  assert.deepEqual(lock.packages['node_modules/remote'], before);
});

test('preserve file, git, directory, link, custom URL and npm alias semantics', () => {
  const entries = [
    { resolved: 'file:../vendor/core.tgz', integrity: 'sha512-local' },
    { resolved: 'git+ssh://git@example.invalid/repo.git#abc', version: '1.0.0' },
    { resolved: '../packages/local', link: true },
    { resolved: 'https://example.invalid/custom.tgz', version: '1.0.0' },
    { resolved: `${nexus}remote/-/remote-1.0.0.tgz`, version: `${nexus}remote/-/remote-1.0.0.tgz` },
  ];
  const lock = {
    lockfileVersion: 3,
    packages: {
      '': { dependencies: { alias: 'npm:foo@1.0.0' } },
      ...Object.fromEntries(entries.map((entry, index) => [`node_modules/${index}`, entry])),
      'node_modules/alias': dependency('foo'),
    },
  };
  const before = structuredClone(lock);
  assert.equal(normalizeLock(lock), 1);
  before.packages['node_modules/alias'].resolved = 'https://registry.npmjs.org/foo/-/foo-1.0.0.tgz';
  assert.deepEqual(lock, before);
});

test('private scope keeps its exact Nexus URL and cannot pretend to exist on public npm', () => {
  const name = '@moabualruz/rice-ui-core';
  const entry = { version: '0.5.0', resolved: `${nexus}${name}/-/rice-ui-core-0.5.0.tgz`, integrity: 'sha512-private' };
  const lock = { lockfileVersion: 3, packages: { '': { dependencies: { [name]: '0.5.0' } }, [`node_modules/${name}`]: entry } };
  const before = structuredClone(lock);
  assert.equal(normalizeLock(lock), 0);
  assert.deepEqual(lock, before);
  entry.resolved = 'https://registry.npmjs.org/@moabualruz/rice-ui-core/-/rice-ui-core-0.5.0.tgz';
  assert.throws(() => normalizeLock(lock), /private.*public registry/);
});

test('classify the actual nested package, not a private ancestor', () => {
  const privateName = '@moabualruz/rice-ui-web';
  const privateEntry = { version: '0.5.0', resolved: `${nexus}${privateName}/-/rice-ui-web-0.5.0.tgz`, integrity: 'sha512-private' };
  const publicName = '@xyflow/react';
  const publicEntry = { version: '12.10.0', resolved: `${nexus}${publicName}/-/react-12.10.0.tgz`, integrity: 'sha512-public' };
  const publicPath = `node_modules/${privateName}/node_modules/${publicName}`;
  const nestedPrivatePath = `node_modules/${privateName}/node_modules/@moabualruz/rice-ui-core`;
  const lock = {
    lockfileVersion: 3,
    packages: { [`node_modules/${privateName}`]: privateEntry, [publicPath]: publicEntry, [nestedPrivatePath]: { ...privateEntry, name: '@moabualruz/rice-ui-core' } },
  };
  const before = structuredClone(lock);
  assert.equal(normalizeLock(lock), 1);
  before.packages[publicPath].resolved = 'https://registry.npmjs.org/@xyflow/react/-/react-12.10.0.tgz';
  assert.deepEqual(lock, before);
  assert.equal(normalizeLock(lock), 0);
});

test('root tracked lock contains only canonical registry endpoints and no integrity drift', () => {
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  const before = structuredClone(lock);
  assert.equal(normalizeLock(lock), 0);
  assert.deepEqual(lock, before);
});

test('npm ci installs the vendored model with a fresh cache and a configured mirror', (t) => {
  const root = new URL('../', import.meta.url);
  const lock = JSON.parse(readFileSync(new URL('package-lock.json', root), 'utf8'));
  const name = '@moabualruz/rice-flow-model';
  const key = `node_modules/${name}`;
  const entry = lock.packages[key];
  const relativeTarball = entry.resolved.slice('file:'.length);
  const project = {
    name: 'portable-lock-fixture',
    version: '1.0.0',
    devDependencies: { [name]: lock.packages[''].devDependencies[name] },
  };
  const dir = mkdtempSync(join(tmpdir(), 'rice-ui-portable-lock-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, dirname(relativeTarball)), { recursive: true });
  cpSync(new URL(relativeTarball, root), join(dir, relativeTarball));
  cpSync(new URL('.npmrc', root), join(dir, '.npmrc'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify(project));
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages: { '': project, [key]: entry } }));

  // npm run exports the parent project's config. Let npm read the fixture's .npmrc directly.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toLowerCase().startsWith('npm_config_')));
  const npm = process.env.npm_execpath ?? join(dirname(process.execPath), 'npm');
  const result = spawnSync(
    process.execPath,
    [npm, 'ci', '--offline', '--registry=http://127.0.0.1:1/repository/npm-group/', '--cache', join(dir, 'cache'), '--no-audit', '--no-fund'],
    { cwd: dir, env, encoding: 'utf8', timeout: 15_000 },
  );
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(readFileSync(join(dir, key, 'package.json'), 'utf8')).version, entry.version);
});

test('fail closed on an unsupported lockfile', () => {
  assert.throws(() => normalizeLock({ lockfileVersion: 1 }), /version 3/);
});
