import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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

test('with RICE_UI_PUBLISH=1 the guard lets a dry run through (and only a dry run is made here)', () => {
  const r = dryRun('core', { RICE_UI_PUBLISH: '1' });
  const out = `${r.stdout}${r.stderr}`;
  assert.match(out, /publish-guard: RICE_UI_PUBLISH=1, publish allowed/);
  // Once the version exists on the registry npm refuses even a dry run with a conflict; the guard has already run by then.
  if (r.status === 0) assert.match(out, /\(dry-run\)/);
  else assert.match(out, /cannot publish over the previously published versions/, out);
});

test('any value other than 1 is refused', () => {
  for (const value of ['', '0', 'true', 'yes']) {
    const r = dryRun('core', { RICE_UI_PUBLISH: value });
    assert.notEqual(r.status, 0, `value ${JSON.stringify(value)}`);
  }
});
