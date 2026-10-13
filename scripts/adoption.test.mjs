import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { test } from 'node:test';
import { startStub } from '../fixtures/adoption/stub.mjs';
import { checkAdoption } from './adoption.mjs';

const source = new URL('../fixtures/adoption/', import.meta.url).pathname;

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
    assert.deepEqual(await initial.json(), [{ id: 'before', name: 'Loaded from product API' }]);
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
    const refreshed = await fetch(`${stub.url}/api/v1/items`, {
      signal: AbortSignal.timeout(5000),
    });
    assert.deepEqual(await refreshed.json(), [{ id: 'after', name: 'Updated through product SSE' }]);
  } finally {
    controller.abort();
    await stub.close();
  }
});
