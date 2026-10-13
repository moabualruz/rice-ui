import assert from 'node:assert/strict';
import { lstat, readFile } from 'node:fs/promises';
import test from 'node:test';
import { requireConnection } from '../src/product.ts';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const pkg = JSON.parse(await read('package.json'));
const tauri = JSON.parse(await read('src-tauri/tauri.conf.json'));
const capability = JSON.parse(await read('src-tauri/capabilities/default.json'));
const cargo = await read('src-tauri/Cargo.toml');

test('standalone packages use exact next-wave and platform pins', async () => {
  const riceNames = ['core', 'tokens', 'web'].map((name) => `@moabualruz/rice-ui-${name}`);
  const coreSpec = pkg.dependencies[riceNames[0]];
  const expectedVersion = coreSpec.startsWith('file:')
    ? JSON.parse(await readFile(new URL(`../node_modules/${riceNames[0]}/package.json`, import.meta.url), 'utf8')).version
    : coreSpec;
  assert.match(expectedVersion, /^\d+\.\d+\.\d+$/);
  for (const name of riceNames) {
    const version = pkg.dependencies[name];
    if (version.startsWith('file:')) {
      assert.ok(version.endsWith(`/${name.replace('@moabualruz/', 'moabualruz-')}-${expectedVersion}.tgz`));
      const installed = new URL(`../node_modules/${name}/`, import.meta.url);
      assert.equal((await lstat(installed)).isSymbolicLink(), false);
      assert.equal(JSON.parse(await readFile(new URL('package.json', installed), 'utf8')).version, expectedVersion);
    } else {
      assert.equal(version, expectedVersion);
    }
  }
  assert.equal(pkg.dependencies.react, '19.2.3');
  assert.equal(pkg.dependencies['react-dom'], '19.2.3');
  assert.equal(pkg.dependencies['@tauri-apps/api'], '2.12.3');
  for (const [name, version] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
    if (riceNames.includes(name) && version.startsWith('file:')) continue;
    assert.match(version, /^\d+\.\d+\.\d+$/);
  }
  assert.ok(!pkg.workspaces);
  assert.match(cargo, /^\[workspace\]$/m);
  assert.match(cargo, /tauri = \{ version = "=2\.12\.3"/);
  assert.doesNotMatch(cargo, /(?:path|workspace)\s*=/);
});

function assertCsp(csp, origins) {
  const entries = csp
    .split(';')
    .filter((part) => part.trim())
    .map((part) => part.trim().split(/\s+/));
  const directives = new Map(entries.map(([name, ...values]) => [name, values]));
  assert.equal(directives.size, entries.length, 'duplicate CSP directive');
  const expected = new Map([
    ...['default-src', 'script-src', 'style-src', 'font-src', 'img-src'].map((name) => [name, ["'self'"]]),
    ['connect-src', ['ipc:', 'http://ipc.localhost', ...origins]],
    ...['object-src', 'base-uri', 'frame-src', 'frame-ancestors', 'form-action'].map((name) => [name, ["'none'"]]),
  ]);
  assert.deepEqual([...directives.keys()].sort(), [...expected.keys()].sort());
  for (const [name, values] of expected) assert.deepEqual([...directives.get(name)].sort(), [...values].sort(), name);
}

const defaultCsp =
  "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src ipc: http://ipc.localhost; object-src 'none'; base-uri 'none'; frame-src 'none'; frame-ancestors 'none'; form-action 'none'";

test('default CSP permits only local assets and IPC', () => {
  assertCsp(defaultCsp, []);
});

test('adopted CSP permits only local assets, IPC and exact configured HTTPS origins', async () => {
  const product = JSON.parse(await read('product.config.json'));
  const origins = product.server.enabled || product.oidc.enabled ? requireConnection(product).origins : [];
  assertCsp(tauri.app.security.csp, origins);
});

test('adopted CSP accepts exact origins and rejects broad, unsafe or mismatched sources', () => {
  const origins = ['https://product.example', 'https://identity.example'];
  const csp = defaultCsp.replace('connect-src ipc: http://ipc.localhost', `connect-src ipc: http://ipc.localhost ${origins.join(' ')}`);
  assertCsp(csp, origins);
  for (const source of ['https:', '*', 'https://*.example', 'https://unexpected.example', "'unsafe-inline'", "'unsafe-eval'"]) {
    assert.throws(() => assertCsp(`${csp}; connect-src ${source}`, origins));
    assert.throws(() => assertCsp(csp.replace('https://product.example', source), origins));
  }
  assert.throws(() => assertCsp(defaultCsp, origins));
});

test('local main window has only owned auth commands', () => {
  assert.equal(capability.local, true);
  assert.equal(capability.remote, undefined);
  assert.deepEqual(capability.windows, ['main']);
  assert.deepEqual(capability.permissions, ['allow-session-store-get', 'allow-session-store-set', 'allow-session-store-clear', 'allow-oidc-loopback-authorize']);
});

test('updater is configuration-only and disabled, with HTTPS private asset placeholder', async () => {
  assert.equal(tauri.bundle.createUpdaterArtifacts, false);
  assert.match(cargo, /^default = \[\]$/m);
  assert.match(cargo, /tauri-plugin-updater = \{ version = "=2\.13\.3", optional = true \}/);
  for (const endpoint of tauri.plugins.updater.endpoints) {
    const url = new URL(endpoint);
    assert.equal(url.protocol, 'https:');
    assert.equal(url.hostname, 'api.github.com');
    assert.match(url.pathname, /\/releases\/assets\//);
  }
  assert.match(tauri.plugins.updater.pubkey, /^REPLACE_ME_/);
  assert.equal(tauri.plugins.updater.dangerousInsecureTransportProtocol, undefined);
  assert.doesNotMatch(await read('src-tauri/src/main.rs'), /tauri_plugin_updater/);
});

test('platform distribution defaults retain ad-hoc and unsigned policies', async () => {
  assert.deepEqual(tauri.bundle.icon, ['icons/icon.png', 'icons/icon.icns', 'icons/icon.ico']);
  for (const path of tauri.bundle.icon) {
    assert.ok((await readFile(new URL(`../src-tauri/${path}`, import.meta.url))).length > 0);
  }
  assert.equal(tauri.bundle.macOS.signingIdentity, '-');
  assert.equal(tauri.bundle.windows.certificateThumbprint, null);
  assert.equal(tauri.bundle.windows.signCommand, null);
  assert.deepEqual(tauri.bundle.targets, ['app', 'appimage', 'nsis']);
  assert.equal(tauri.build.frontendDist, '../dist');
});

test('HTML uses external JavaScript and published emitted styles', async () => {
  const html = await read('index.html');
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.match(scripts[0][1], /src="\/src\/main\.tsx"/);
  assert.equal(scripts[0][2].trim(), '');
  const entry = await read('src/main.tsx');
  assert.match(entry, /@moabualruz\/rice-ui-web\/stylex\.css/);
  assert.match(entry, /@moabualruz\/rice-ui-tokens\/themes\.css/);
  const vite = await read('vite.config.ts');
  assert.match(vite, /base: '\.\/'/);
  assert.match(vite, /assetsInlineLimit: 0/);
  assert.match(vite, /cssCodeSplit: false/);
  assert.doesNotMatch(vite, /packages\/|apps\/|alias:/);
});
