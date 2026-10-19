import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES = ['tokens', 'core', 'web', 'native'];

// Real `npm publish --dry-run` from each package directory runs its prepublishOnly script. Nothing is uploaded.
function dryRun(dir, env) {
  const clean = { ...process.env };
  delete clean.RICE_UI_PUBLISH;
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

test('the public npm registry is refused even with RICE_UI_PUBLISH=1, whether named or defaulted', () => {
  for (const registry of ['https://registry.npmjs.org/', 'https://REGISTRY.NPMJS.ORG/', 'https://registry.yarnpkg.com/']) {
    const r = dryRun('core', { RICE_UI_PUBLISH: '1', npm_config_registry: registry });
    assert.notEqual(r.status, 0, registry);
    assert.match(`${r.stdout}${r.stderr}`, /publish-guard: refusing to publish: the registry is the public/, registry);
  }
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
