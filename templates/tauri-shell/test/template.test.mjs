import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const pkg = JSON.parse(await read('package.json'));
const tauri = JSON.parse(await read('src-tauri/tauri.conf.json'));
const capability = JSON.parse(await read('src-tauri/capabilities/default.json'));
const cargo = await read('src-tauri/Cargo.toml');

test('standalone packages use exact next-wave and platform pins', () => {
  for (const name of ['core', 'tokens', 'web']) {
    assert.equal(pkg.dependencies[`@moabualruz/rice-ui-${name}`], '0.4.0');
  }
  assert.equal(pkg.dependencies.react, '19.2.3');
  assert.equal(pkg.dependencies['react-dom'], '19.2.3');
  assert.equal(pkg.dependencies['@tauri-apps/api'], '2.12.3');
  for (const version of Object.values({ ...pkg.dependencies, ...pkg.devDependencies })) {
    assert.match(version, /^\d+\.\d+\.\d+$/);
  }
  assert.ok(!pkg.workspaces);
  assert.match(cargo, /^\[workspace\]$/m);
  assert.match(cargo, /tauri = \{ version = "=2\.12\.3"/);
  assert.doesNotMatch(cargo, /(?:path|workspace)\s*=/);
});

test('production CSP permits only local assets and IPC', () => {
  const directives = new Map(
    tauri.app.security.csp.split(';').map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name, values];
    }),
  );
  assert.deepEqual(directives.get('script-src'), ["'self'"]);
  assert.deepEqual(directives.get('style-src'), ["'self'"]);
  assert.deepEqual(directives.get('connect-src'), ['ipc:', 'http://ipc.localhost']);
  for (const directive of ['object-src', 'base-uri', 'frame-src', 'frame-ancestors', 'form-action']) {
    assert.deepEqual(directives.get(directive), ["'none'"]);
  }
  assert.doesNotMatch(tauri.app.security.csp, /unsafe-|https:|\*/);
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
