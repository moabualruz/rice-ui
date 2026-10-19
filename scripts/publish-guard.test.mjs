import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES = ['tokens', 'core', 'web', 'native'];

// Real `npm publish --dry-run` from each package directory runs its prepublishOnly script. Nothing is uploaded.
const AMBIENT = /^(?:RICE_UI_PUBLISH(?:_REGISTRY)?|npm_config_(?:registry|userconfig|globalconfig|@.*)|NPM_CONFIG_(?:REGISTRY|USERCONFIG|GLOBALCONFIG|@.*))$/i;
function dryRun(dir, env) {
  const clean = Object.fromEntries(Object.entries(process.env).filter(([key]) => !AMBIENT.test(key)));
  return spawnSync('npm', ['publish', '--dry-run', '--ignore-scripts=false'], { cwd: resolve(repo, 'packages', dir), env: { ...clean, ...env }, encoding: 'utf8' });
}

for (const dir of PACKAGES) {
  test(`${dir}: npm publish is refused without RICE_UI_PUBLISH=1`, () => {
    const r = dryRun(dir, {});
    assert.notEqual(r.status, 0);
    assert.match(`${r.stdout}${r.stderr}`, /publish-guard: refusing to publish/);
  });
}

// The manifests name no registry, so the publish target is the operator's. Nothing is uploaded: the registry here is a closed loopback port.
const closed = { npm_config_registry: 'http://127.0.0.1:9/repository/npm-hosted/', npm_config_fetch_retries: '0' };

test('with RICE_UI_PUBLISH=1 and a private registry the guard lets a dry run through (and only a dry run is made here)', () => {
  const r = dryRun('core', { RICE_UI_PUBLISH: '1', ...closed });
  const out = `${r.stdout}${r.stderr}`;
  assert.match(out, /publish-guard: RICE_UI_PUBLISH=1, publish allowed/);
});

const hosted = closed.npm_config_registry;
const group = 'http://127.0.0.1:9/repository/npm-group/';
const scope = 'npm_config_@moabualruz:registry';
const nothing = { npm_config_userconfig: '/nonexistent/rice-ui-user.npmrc', npm_config_globalconfig: '/nonexistent/rice-ui-global.npmrc' };
const publish = (env) => dryRun('core', { RICE_UI_PUBLISH: '1', npm_config_fetch_retries: '0', ...env });
const allowed = (r) => /publish-guard: RICE_UI_PUBLISH=1, publish allowed/.test(`${r.stdout}${r.stderr}`);
const refusal = /publish-guard: refusing to publish: the registry is not the private npm-hosted registry/;

test('the public npm registry is refused even with RICE_UI_PUBLISH=1, however it is spelled', () => {
  for (const registry of [
    'https://registry.npmjs.org/',
    'https://REGISTRY.NPMJS.ORG/',
    'https://registry.npmjs.org./repository/npm-hosted/',
    'https://registry.npmjs.com/',
    'https://registry.yarnpkg.com/',
  ]) {
    const r = publish({ npm_config_registry: registry });
    assert.notEqual(r.status, 0, registry);
    assert.match(`${r.stdout}${r.stderr}`, refusal, registry);
  }
});

test('an unset registry (npm defaults to npmjs) and the group registry are refused', () => {
  for (const env of [nothing, { ...nothing, npm_config_registry: group }]) {
    const r = publish(env);
    assert.notEqual(r.status, 0, JSON.stringify(env));
    assert.match(`${r.stdout}${r.stderr}`, refusal);
  }
});

test('NPM_CONFIG_REGISTRY, which npm does not hand to the script, is read through npm and honoured both ways', () => {
  assert.equal(allowed(publish({ NPM_CONFIG_REGISTRY: hosted })), true);
  const r = publish({ NPM_CONFIG_REGISTRY: 'https://registry.npmjs.org/' });
  assert.notEqual(r.status, 0);
  assert.match(`${r.stdout}${r.stderr}`, refusal);
});

test('the registry npm uses for the @moabualruz scope is the one checked, not the default', () => {
  for (const env of [
    { npm_config_registry: hosted, [scope]: 'https://registry.npmjs.org/' },
    { npm_config_registry: hosted, [scope]: group },
  ]) {
    const r = publish(env);
    assert.notEqual(r.status, 0, JSON.stringify(env));
    assert.match(`${r.stdout}${r.stderr}`, refusal);
  }
  assert.equal(allowed(publish({ npm_config_registry: group, [scope]: hosted })), true);
});

test('RICE_UI_PUBLISH_REGISTRY, when set, must be the registry that receives the publish', () => {
  assert.equal(allowed(publish({ npm_config_registry: hosted, RICE_UI_PUBLISH_REGISTRY: hosted })), true);
  const r = publish({ npm_config_registry: hosted, RICE_UI_PUBLISH_REGISTRY: 'http://127.0.0.1:10/repository/npm-hosted/' });
  assert.notEqual(r.status, 0);
  assert.match(`${r.stdout}${r.stderr}`, refusal);
});

test('no package manifest names a registry', () => {
  for (const dir of PACKAGES) {
    const manifest = JSON.parse(readFileSync(resolve(repo, 'packages', dir, 'package.json'), 'utf8'));
    assert.equal(manifest.publishConfig?.registry, undefined, `${dir}: publishConfig.registry must stay out of the manifest`);
  }
});

test('any value other than 1 is refused', () => {
  for (const value of ['', '0', 'true', 'yes']) {
    const r = dryRun('core', { RICE_UI_PUBLISH: value });
    assert.notEqual(r.status, 0, `value ${JSON.stringify(value)}`);
  }
});
