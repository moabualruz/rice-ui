import assert from 'node:assert/strict';
import { fork, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

test('aborting catalog asset responses closes their actual file descriptors', { timeout: 10_000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'rice-catalog-stream-'));
  await writeFile(join(root, 'asset.js'), Buffer.alloc(8 * 1024 * 1024, 32));
  const server = fork(new URL('../packages/web/scripts/serve-static.mjs', import.meta.url), [root, '0'], {
    execArgv: ['--import', new URL('./fixtures/catalog-stream-observer.mjs', import.meta.url).href],
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  t.diagnostic(`owned catalog server pid ${server.pid}`);
  const opened = new Map();
  const closed = new Map();
  server.on('message', ({ event, id, descriptor }) => {
    if (event === 'open') opened.set(id, descriptor);
    if (event === 'close') closed.set(id, descriptor);
  });
  const exited = once(server, 'exit');
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill('SIGTERM');
      const force = setTimeout(() => server.kill('SIGKILL'), 1_000);
      await exited;
      clearTimeout(force);
    }
    await rm(root, { recursive: true, force: true });
  });
  const [output] = await Promise.race([
    once(server.stdout, 'data'),
    exited.then(([code, signal]) => {
      throw new Error(`owned catalog server exited before readiness (${signal ?? code})`);
    }),
  ]);
  const port = Number(String(output).match(/http:\/\/127\.0\.0\.1:(\d+)/)?.[1]);
  assert.ok(port > 0, 'native server reported its actual assigned port');
  await Promise.all(
    Array.from(
      { length: 16 },
      () =>
        new Promise((resolve, reject) => {
          const request = get(`http://127.0.0.1:${port}/asset.js`, (response) => {
            if (response.statusCode !== 200) {
              response.destroy();
              reject(new Error(`asset response HTTP ${response.statusCode}`));
              return;
            }
            response.once('data', () => {
              response.destroy();
              request.destroy();
              resolve();
            });
            response.on('error', (error) => {
              if (error.code !== 'ECONNRESET') reject(error);
            });
          });
          request.on('error', reject);
        }),
    ),
  );
  const deadline = Date.now() + 1_000;
  while (closed.size < 16 && Date.now() < deadline) await delay(10);
  assert.equal(opened.size, 16, 'all requests opened a real asset stream');
  assert.ok([...opened.values()].every(Number.isInteger), 'native open events bound file descriptors');
  assert.deepEqual(closed, opened, 'aborted response streams retained file descriptors');
});

test('a product starts the server by its command name', { timeout: 10_000, skip: process.platform === 'win32' }, async (t) => {
  const web = new URL('../packages/web/', import.meta.url);
  const { bin, files } = JSON.parse(await readFile(new URL('package.json', web), 'utf8'));
  const target = bin['rice-ui-serve-static'];
  assert.ok(files.includes(target), 'the package ships the file behind its command');
  const product = await mkdtemp(join(tmpdir(), 'rice-catalog-command-'));
  t.after(() => rm(product, { recursive: true, force: true }));
  await writeFile(join(product, 'index.html'), 'the catalog');
  await symlink(new URL(target, web), join(product, 'rice-ui-serve-static'));
  const server = spawn('./rice-ui-serve-static', ['.', '0'], { cwd: product, stdio: ['ignore', 'pipe', 'inherit'] });
  const exited = once(server, 'exit');
  t.after(async () => {
    server.kill('SIGTERM');
    await exited;
  });
  const [output] = await Promise.race([
    once(server.stdout, 'data'),
    exited.then(([code, signal]) => {
      throw new Error(`the command ended before it was ready (${signal ?? code})`);
    }),
  ]);
  const response = await fetch(String(output).match(/http:\/\/127\.0\.0\.1:\d+/)[0]);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'the catalog');
});

test('symlinks escaping the served folder are refused while internal symlinks work', { timeout: 10_000, skip: process.platform === 'win32' }, async (t) => {
  const base = await mkdtemp(join(tmpdir(), 'rice-catalog-symlink-'));
  const served = join(base, 'served');
  const outside = join(base, 'outside');
  await mkdir(served);
  await mkdir(outside);
  await writeFile(join(outside, 'secret.txt'), 'outside-content');
  await writeFile(join(outside, 'index.html'), 'outside-index');
  await writeFile(join(served, 'real.txt'), 'inside-content');
  await symlink(join(outside, 'secret.txt'), join(served, 'escape.txt'));
  await symlink(outside, join(served, 'escape-dir'));
  await symlink(join(served, 'real.txt'), join(served, 'inside-link.txt'));
  const server = spawn(process.execPath, [new URL('../packages/web/scripts/serve-static.mjs', import.meta.url).pathname, served, '0'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const exited = once(server, 'exit');
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill('SIGTERM');
      await exited;
    }
    await rm(base, { recursive: true, force: true });
  });
  const [output] = await Promise.race([
    once(server.stdout, 'data'),
    exited.then(([code, signal]) => {
      throw new Error(`server exited before readiness (${signal ?? code})`);
    }),
  ]);
  const origin = String(output).match(/http:\/\/127\.0\.0\.1:\d+/)[0];

  const fileEscape = await fetch(`${origin}/escape.txt`);
  assert.equal(fileEscape.status, 403);
  assert.equal(await fileEscape.text(), '');

  const dirFileEscape = await fetch(`${origin}/escape-dir/secret.txt`);
  assert.equal(dirFileEscape.status, 403);
  assert.equal(await dirFileEscape.text(), '');

  const dirIndexEscape = await fetch(`${origin}/escape-dir`);
  assert.equal(dirIndexEscape.status, 403);
  assert.equal(await dirIndexEscape.text(), '');

  const internalLink = await fetch(`${origin}/inside-link.txt`);
  assert.equal(internalLink.status, 200);
  assert.equal(await internalLink.text(), 'inside-content');
});
