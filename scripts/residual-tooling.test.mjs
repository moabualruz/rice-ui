import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkAdoption } from './adoption.mjs';
import { consumerRegistryMode } from './pack-lib.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const scratch = () => mkdtempSync(join(tmpdir(), 'rice-ui-residual-'));

// The host-replacement modes are repository policy; npm's own behavior under them is exercised by the real installs of the pack phase (local
// tarballs in 'npmjs' mode, scripts/fixtures.mjs and scripts/csp-fixture.mjs) and by the loopback registry in scripts/adoption.test.mjs, not by reading npm internals.
test('local consumers keep file tarballs with npmjs host replacement, registry-only consumers use always', () => {
  assert.equal(consumerRegistryMode(), 'npmjs');
  assert.equal(consumerRegistryMode(false), 'npmjs');
  assert.equal(consumerRegistryMode(true), 'always');
});

test('adoption rejects an entire symlinked dependency root despite matching installed versions', { skip: process.platform === 'win32' }, () => {
  const directory = scratch();
  const source = join(root, 'fixtures/adoption');
  const product = join(directory, 'product');
  try {
    cpSync(source, product, {
      recursive: true,
      filter: (path) => !['node_modules', 'dist-web', 'dist-mobile'].some((name) => path === join(source, name) || path.startsWith(`${join(source, name)}${sep}`)),
    });
    const file = join(product, 'package-lock.json');
    const lock = JSON.parse(readFileSync(file, 'utf8'));
    lock.packages = Object.fromEntries(Object.entries(lock.packages).filter(([path]) => !path || path.startsWith('node_modules/@moabualruz/rice-ui-')));
    writeFileSync(file, JSON.stringify(lock));
    for (const [path, entry] of Object.entries(lock.packages)) {
      if (!path) continue;
      mkdirSync(join(product, path), { recursive: true });
      writeFileSync(join(product, path, 'package.json'), JSON.stringify({ version: entry.version }));
    }
    assert.equal(checkAdoption(product, true).packages, 4);
    const external = join(directory, 'separate-fixture-install');
    renameSync(join(product, 'node_modules'), external);
    symlinkSync(external, join(product, 'node_modules'));
    assert.throws(() => checkAdoption(product, true), /node_modules root must be a real nonsymlink directory/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('owned local static server rejects malformed escapes and continues serving', { timeout: 10000 }, async (context) => {
  const directory = scratch();
  writeFileSync(join(directory, 'index.html'), 'still serving');
  const server = fork(join(root, 'packages/web/scripts/serve-static.mjs'), [directory, '0'], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  const exited = once(server, 'exit');
  context.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill('SIGTERM');
      await exited;
    }
    rmSync(directory, { recursive: true, force: true });
  });
  const [output] = await Promise.race([
    once(server.stdout, 'data'),
    exited.then(() => {
      throw new Error('owned static server exited before readiness');
    }),
  ]);
  const port = Number(String(output).match(/127\.0\.0\.1:(\d+)/)?.[1]);
  assert.ok(port > 0);
  const request = (path) =>
    new Promise((resolve, reject) => {
      get({ hostname: '127.0.0.1', port, path }, (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          body += chunk;
        });
        response.on('end', () => resolve({ status: response.statusCode, body }));
      }).on('error', reject);
    });
  for (const path of ['/%', '/%E0%A4%A']) assert.equal((await request(path)).status, 400);
  assert.deepEqual(await request('/index.html'), { status: 200, body: 'still serving' });
  assert.equal(server.exitCode, null);
});
