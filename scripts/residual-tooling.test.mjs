import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkAdoption } from './adoption.mjs';
import { consumerRegistryMode } from './pack-lib.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const scratch = () => mkdtempSync(join(tmpdir(), 'rice-ui-residual-'));

test('actual npm registry-resolution owner preserves local tarballs in local/CSP mode', () => {
  const global = spawnSync('npm', ['root', '-g'], { encoding: 'utf8' });
  assert.equal(global.status, 0);
  const npmRequire = createRequire(join(global.stdout.trim(), 'npm/package.json'));
  const Arborist = npmRequire('@npmcli/arborist');
  const path = join(dirname(npmRequire.resolve('@npmcli/arborist')), 'arborist/reify.js');
  const source = readFileSync(path, 'utf8');
  const body = source.match(/#registryResolved \(resolved\) \{([\s\S]*?)\n {2}\}/)?.[1];
  assert.ok(body, 'installed native npm registry-resolution method is available');
  const rewrite = new Function('hgi', `return function (resolved) {${body}}`)(npmRequire('hosted-git-info'));
  const registry = 'http://100.77.52.131:8081/repository/npm-group/';
  const local = 'file:/owned/pack/rice-ui-core-1.0.0.tgz';
  const publicTarball = 'https://registry.npmjs.org/example/-/example-1.0.0.tgz';
  const localOwner = new Arborist({ registry, replaceRegistryHost: consumerRegistryMode() });
  assert.equal(consumerRegistryMode(), 'npmjs');
  assert.equal(rewrite.call(localOwner, local), local);
  assert.equal(new URL(rewrite.call(localOwner, publicTarball)).hostname, '100.77.52.131');
  const registryOnly = new Arborist({ registry, replaceRegistryHost: consumerRegistryMode(true) });
  assert.equal(consumerRegistryMode(true), 'always');
  assert.notEqual(rewrite.call(registryOnly, local), local, 'the actual always-mode owner demonstrates why local mode must differ');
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
