import assert from 'node:assert/strict';
import { execFileSync, fork, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { test } from 'node:test';
import { startStub } from '../fixtures/adoption/stub.mjs';
import { adoptionRegistry, bindRegistry, checkAdoption, PLACEHOLDER_REGISTRY, runAdoptionCommand, stageAdoption } from './adoption.mjs';

const source = new URL('../fixtures/adoption/', import.meta.url).pathname;

async function registryFixture(context, directory) {
  assert.equal(readFileSync(join(directory, '.registry-fixture'), 'utf8'), 'owned-loopback-only');
  const child = fork(new URL('../packages/web/scripts/serve-static.mjs', import.meta.url), [directory, '0'], { silent: true });
  const exited = once(child, 'exit');
  context.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await exited;
  });
  const [output] = await Promise.race([
    once(child.stdout, 'data'),
    exited.then(() => {
      throw new Error('owned registry fixture exited before readiness');
    }),
  ]);
  const url = output.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(url, 'registry must be the newly owned loopback server');
  return url;
}

test('adoption npm preserves locked private and public endpoints despite inherited host rewriting', { timeout: 30000 }, async (context) => {
  const directory = mkdtempSync(join(realpathSync(tmpdir()), 'rice-adoption-registry-'));
  const sentinel = join(directory, '.registry-fixture');
  writeFileSync(sentinel, 'owned-loopback-only');
  context.after(() => {
    assert.equal(readFileSync(sentinel, 'utf8'), 'owned-loopback-only');
    rmSync(directory, { recursive: true });
  });
  const endpoints = {};
  for (const role of ['private', 'public']) {
    const serverRoot = join(directory, role);
    const packageRoot = join(serverRoot, 'package');
    mkdirSync(packageRoot, { recursive: true });
    writeFileSync(join(serverRoot, '.registry-fixture'), 'owned-loopback-only');
    const name = role === 'private' ? '@moabualruz/registry-fixture' : 'registry-fixture-public';
    writeFileSync(join(packageRoot, 'package.json'), JSON.stringify({ name, version: '0.0.0', description: role }));
    const tarball = join(serverRoot, `${role}.tgz`);
    execFileSync('tar', ['-czf', tarball, '-C', serverRoot, 'package']);
    const url = await registryFixture(context, serverRoot);
    endpoints[role] = { name, resolved: `${url}/${role}.tgz`, integrity: `sha512-${createHash('sha512').update(readFileSync(tarball)).digest('base64')}`, url };
  }
  const consumer = join(directory, 'consumer');
  mkdirSync(consumer);
  const dependencies = Object.fromEntries(Object.values(endpoints).map(({ name }) => [name, '0.0.0']));
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ name: 'adoption-registry-fixture', version: '0.0.0', dependencies }));
  writeFileSync(join(consumer, '.npmrc'), `replace-registry-host=never\nregistry=${endpoints.public.url}/\n@moabualruz:registry=${endpoints.private.url}/\n`);
  const lock = JSON.stringify({
    name: 'adoption-registry-fixture',
    version: '0.0.0',
    lockfileVersion: 3,
    packages: {
      '': { name: 'adoption-registry-fixture', version: '0.0.0', dependencies },
      ...Object.fromEntries(Object.values(endpoints).map(({ name, resolved, integrity }) => [`node_modules/${name}`, { version: '0.0.0', resolved, integrity }])),
    },
  });
  writeFileSync(join(consumer, 'package-lock.json'), lock);
  const userconfig = join(directory, 'user.npmrc');
  writeFileSync(userconfig, `replace-registry-host=always\nregistry=${endpoints.public.url}/\n`);
  const inherited = {
    npm_config_userconfig: userconfig,
    npm_config_cache: join(directory, 'cache'),
    npm_config_replace_registry_host: 'always',
    NPM_CONFIG_REPLACE_REGISTRY_HOST: 'always',
    npm_config_registry: `${endpoints.public.url}/`,
    NPM_CONFIG_REGISTRY: `${endpoints.public.url}/`,
    npm_config_update_notifier: 'false',
  };
  const previous = Object.fromEntries(Object.keys(inherited).map((key) => [key, process.env[key]]));
  Object.assign(process.env, inherited);
  context.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  for (const [key, expected] of [
    ['registry', `${endpoints.public.url}/`],
    ['@moabualruz:registry', `${endpoints.private.url}/`],
  ]) {
    const result = spawnSync('npm', ['config', 'get', key], { cwd: consumer, encoding: 'utf8' });
    assert.equal(result.status, 0);
    assert.equal(result.stdout.trim(), expected, 'ordinary registry selection remains project-owned');
  }
  runAdoptionCommand('npm', ['ci', '--ignore-scripts', '--no-workspaces', '--no-audit', '--no-fund', '--fetch-retries=0'], consumer);
  assert.equal(readFileSync(join(consumer, 'package-lock.json'), 'utf8'), lock, 'native npm must preserve the exact lock bytes');
  for (const [role, { name }] of Object.entries(endpoints)) {
    const installed = JSON.parse(readFileSync(join(consumer, 'node_modules', name, 'package.json'), 'utf8'));
    assert.equal(installed.description, role, 'native npm installed the intended endpoint payload');
  }
});

function mutated(change) {
  const directory = mkdtempSync(join(tmpdir(), 'rice-adoption-negative-'));
  try {
    cpSync(source, directory, {
      recursive: true,
      filter: (path) => !['node_modules', 'dist-web', 'dist-mobile'].some((name) => path === join(source, name) || path.startsWith(`${join(source, name)}${sep}`)),
    });
    change(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function json(directory, path, update) {
  const file = join(directory, path);
  const value = JSON.parse(readFileSync(file, 'utf8'));
  update(value);
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

test('committed product pins and template provenance are independently verifiable', () => {
  assert.deepEqual(checkAdoption(), {
    version: '0.5.0',
    template: 'rice-ui-v0.5.0',
    packages: 4,
  });
});

test('staged adoption fixture includes its shared API parser beside the output', () => {
  const directory = mkdtempSync(join(realpathSync(tmpdir()), 'rice-adoption-shared-'));
  try {
    const output = join(directory, 'adoption');
    stageAdoption(output);
    assert.equal(readFileSync(join(directory, 'shared/name-filter.mjs'), 'utf8'), readFileSync(join(source, '../shared/name-filter.mjs'), 'utf8'));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('dependency ranges and workspace locks fail adoption', () => {
  mutated((directory) => {
    json(directory, 'package.json', (pkg) => {
      pkg.workspaces = ['mobile'];
    });
    assert.throws(() => checkAdoption(directory), /cannot use workspaces/);
  });
  mutated((directory) => {
    json(directory, 'package-lock.json', (lock) => {
      lock.packages['node_modules/@moabualruz/rice-ui-core'].link = true;
    });
    assert.throws(() => checkAdoption(directory), /workspace link/);
  });
  mutated((directory) => {
    json(directory, 'package.json', (pkg) => {
      pkg.dependencies['@moabualruz/rice-ui-web'] = '^0.5.0';
    });
    assert.throws(() => checkAdoption(directory), /committed lock differs/);
  });
});

test('vendored template drift fails instead of silently regenerating the lock', () => {
  mutated((directory) => {
    writeFileSync(join(directory, 'mobile/template/App.tsx'), 'changed template\n');
    assert.throws(() => checkAdoption(directory), /template drift/);
  });
});

test('private package origin and integrity are required', () => {
  for (const change of [
    (entry) => {
      entry.resolved = 'file:../../../packages/core';
    },
    (entry) => {
      entry.resolved = 'https://registry.npmjs.org/core.tgz';
    },
    (entry) => {
      delete entry.integrity;
    },
  ]) {
    mutated((directory) => {
      json(directory, 'package-lock.json', (lock) => change(lock.packages['node_modules/@moabualruz/rice-ui-core']));
      assert.throws(() => checkAdoption(directory));
    });
  }
});

function installedFixture(directory) {
  const optional = 'node_modules/lightningcss-android-arm64';
  json(directory, 'package-lock.json', (lock) => {
    assert.equal(lock.packages[optional].optional, true);
    assert.deepEqual(lock.packages[optional].os, ['android']);
    lock.packages = Object.fromEntries(Object.entries(lock.packages).filter(([path]) => !path || path.startsWith('node_modules/@moabualruz/rice-ui-') || path === optional));
    for (const [path, entry] of Object.entries(lock.packages)) {
      if (!path || entry.optional) continue;
      mkdirSync(join(directory, path), { recursive: true });
      writeFileSync(join(directory, path, 'package.json'), JSON.stringify({ version: entry.version }));
    }
  });
  return optional;
}

test('npm may omit platform-optional packages but never a required package', () => {
  mutated((directory) => {
    installedFixture(directory);
    assert.equal(checkAdoption(directory, true).packages, 4);
    rmSync(join(directory, 'node_modules/@moabualruz/rice-ui-core'), { recursive: true });
    assert.throws(() => checkAdoption(directory, true), /required package missing/);
  });
});

test('a present optional package still cannot be a symlink', {
  skip: process.platform === 'win32',
}, () => {
  mutated((directory) => {
    const optional = installedFixture(directory);
    mkdirSync(join(directory, 'outside'));
    symlinkSync(join(directory, 'outside'), join(directory, optional));
    assert.throws(() => checkAdoption(directory, true), /symlink is forbidden/);
  });
});

test('a real installed-package symlink cannot masquerade as an independent consumer', {
  skip: process.platform === 'win32',
}, () => {
  mutated((directory) => {
    const lock = JSON.parse(readFileSync(join(directory, 'package-lock.json'), 'utf8'));
    const first = Object.keys(lock.packages).find((path) => path);
    mkdirSync(join(directory, 'outside'));
    mkdirSync(join(directory, first, '..'), { recursive: true });
    symlinkSync(join(directory, 'outside'), join(directory, first));
    assert.throws(() => checkAdoption(directory, true), /symlink is forbidden/);
  });
});

test('the product stub exposes real GET and an SSE-triggered refreshed state', async () => {
  const stub = await startStub();
  const controller = new AbortController();
  try {
    const initial = await fetch(`${stub.url}/api/v1/items`, {
      signal: AbortSignal.timeout(5000),
    });
    assert.deepEqual(await initial.json(), {
      items: [
        { id: 'before', name: 'Loaded from product API' },
        { id: 'second', name: 'Second product item' },
      ],
      next_page_token: '',
    });
    assert.equal(initial.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
    const firstPage = await fetch(`${stub.url}/api/v1/items?page_size=1`);
    const firstPageBody = await firstPage.json();
    assert.deepEqual(firstPageBody.items, [{ id: 'before', name: 'Loaded from product API' }]);
    assert.match(firstPageBody.next_page_token, /^p1\.[A-Za-z0-9_-]{43}$/);
    assert.match(firstPage.headers.get('link'), /rel="next"/);
    const revalidated = await fetch(`${stub.url}/api/v1/items?page_size=1`, { headers: { 'if-none-match': firstPage.headers.get('etag') } });
    assert.equal(revalidated.status, 304);
    assert.equal(await revalidated.text(), '');
    const nextPage = await fetch(`${stub.url}/api/v1/items?page_size=1&page_token=${encodeURIComponent(firstPageBody.next_page_token)}`);
    assert.deepEqual(await nextPage.json(), {
      items: [{ id: 'second', name: 'Second product item' }],
      next_page_token: '',
    });
    const filtered = await fetch(`${stub.url}/api/v1/items?filter=${encodeURIComponent('name = "Second product item"')}`);
    assert.deepEqual((await filtered.json()).items, [{ id: 'second', name: 'Second product item' }]);
    const unsupported = await fetch(`${stub.url}/api/v1/items?offset=1`);
    assert.equal(unsupported.status, 400);
    assert.equal((await unsupported.json()).code, 'invalid-argument');
    const response = await fetch(`${stub.url}/api/v1/events`, {
      signal: controller.signal,
    });
    assert.equal(response.headers.get('content-type'), 'text/event-stream');
    const reader = response.body.getReader();
    assert.match(new TextDecoder().decode((await reader.read()).value), /connected/);
    const changed = await fetch(`${stub.url}/api/v1/fixture/change`, {
      method: 'POST',
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(changed.status, 204);
    assert.match(new TextDecoder().decode((await reader.read()).value), /event: items-changed/);
    const stalePage = await fetch(`${stub.url}/api/v1/items?page_size=1&page_token=${encodeURIComponent(firstPageBody.next_page_token)}`);
    assert.equal(stalePage.status, 400);
    assert.equal((await stalePage.json()).code, 'invalid-page-token');
    const refreshed = await fetch(`${stub.url}/api/v1/items`, {
      signal: AbortSignal.timeout(5000),
    });
    assert.deepEqual(await refreshed.json(), {
      items: [{ id: 'after', name: 'Updated through product SSE' }],
      next_page_token: '',
    });
  } finally {
    controller.abort();
    await stub.close();
  }
});

test('the tracked fixture holds only the reserved placeholder, and a run binds the operator registry into its own copy', () => {
  const lock = readFileSync(join(source, 'package-lock.json'), 'utf8');
  const npmrc = readFileSync(join(source, '.npmrc'), 'utf8');
  assert.ok(lock.includes(PLACEHOLDER_REGISTRY) && npmrc.includes(PLACEHOLDER_REGISTRY));
  const registry = adoptionRegistry({ NPM_CONFIG_REGISTRY: 'http://192.0.2.10:8081/repository/npm-group' });
  assert.equal(registry, 'http://192.0.2.10:8081/repository/npm-group/');
  mutated((directory) => {
    bindRegistry(directory, registry);
    assert.ok(!readFileSync(join(directory, 'package-lock.json'), 'utf8').includes('registry.invalid'));
    assert.ok(readFileSync(join(directory, '.npmrc'), 'utf8').includes(registry));
    assert.equal(checkAdoption(directory, false, registry).packages, 4);
    assert.throws(() => checkAdoption(directory), /lock must reference the private registry/);
  });
});

test('the adoption registry must be an explicit private npm-group URL without credentials', () => {
  for (const env of [
    {},
    { NPM_CONFIG_REGISTRY: '' },
    { NPM_CONFIG_REGISTRY: 'https://registry.npmjs.org/' },
    { NPM_CONFIG_REGISTRY: 'http://192.0.2.10:8081/repository/npm-hosted/' },
    { NPM_CONFIG_REGISTRY: 'http://user:pw@192.0.2.10:8081/repository/npm-group/' },
    { NPM_CONFIG_REGISTRY: 'http://registry.invalid/repository/npm-group/' },
  ])
    assert.throws(() => adoptionRegistry(env), /adoption:/, JSON.stringify(env));
});
