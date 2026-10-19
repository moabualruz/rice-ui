import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wrapper = resolve(repo, 'scripts/publish-package.mjs');
const PACKAGES = ['tokens', 'core', 'web', 'native'];

// Real `npm publish --dry-run` from each package directory runs its prepublishOnly script. Nothing is uploaded: every registry here is a closed
// loopback port, and the wrapper is only ever run with --dry-run.
const AMBIENT = /^(?:RICE_UI_PUBLISH(?:_REGISTRY|_TARGET)?|npm_config_(?:registry|userconfig|globalconfig|@.*)|NPM_CONFIG_(?:REGISTRY|USERCONFIG|GLOBALCONFIG|@.*))$/i;
// The user and global npmrc of the host (a scope mapping to the group is the documented operator setup) never reach a test: both point at files that do not exist.
const nothing = { npm_config_userconfig: '/nonexistent/rice-ui-user.npmrc', npm_config_globalconfig: '/nonexistent/rice-ui-global.npmrc', npm_config_fetch_retries: '0' };
const hosted = 'http://127.0.0.1:9/repository/npm-hosted/';
const group = 'http://127.0.0.1:9/repository/npm-group/';
const npmjs = 'https://registry.npmjs.org/';
const scope = 'npm_config_@moabualruz:registry';
const text = (r) => `${r.stdout}${r.stderr}`;

function environment(env) {
  const clean = Object.fromEntries(Object.entries(process.env).filter(([key]) => !AMBIENT.test(key)));
  return { ...clean, ...nothing, ...env };
}

// A raw npm publish from a package directory, the way an operator could still type it.
function dryRun(dir, env, args = []) {
  return spawnSync('npm', ['publish', '--dry-run', '--ignore-scripts=false', ...args], { cwd: resolve(repo, 'packages', dir), env: environment(env), encoding: 'utf8' });
}

// The supported route.
function wrapped(args, env) {
  return spawnSync(process.execPath, [wrapper, ...args], { cwd: repo, env: environment(env), encoding: 'utf8' });
}

const publish = (env) => wrapped(['core', '--dry-run'], { RICE_UI_PUBLISH: '1', RICE_UI_PUBLISH_REGISTRY: hosted, ...env });
const allowed = (r) => /publish-guard: RICE_UI_PUBLISH=1, publish allowed/.test(text(r));

for (const dir of PACKAGES) {
  test(`${dir}: npm publish is refused without RICE_UI_PUBLISH=1`, () => {
    const r = dryRun(dir, {});
    assert.notEqual(r.status, 0);
    assert.match(text(r), /publish-guard: refusing to publish/);
  });
}

test('any value other than 1 is refused', () => {
  for (const value of ['', '0', 'true', 'yes']) {
    const r = dryRun('core', { RICE_UI_PUBLISH: value });
    assert.notEqual(r.status, 0, `value ${JSON.stringify(value)}`);
  }
});

test('no package manifest names a registry', () => {
  for (const dir of PACKAGES) {
    const manifest = JSON.parse(readFileSync(resolve(repo, 'packages', dir, 'package.json'), 'utf8'));
    assert.equal(manifest.publishConfig?.registry, undefined, `${dir}: publishConfig.registry must stay out of the manifest`);
  }
});

test('a raw npm publish is refused even with RICE_UI_PUBLISH=1 and a private registry: npm shows a script no --@scope:registry flag', () => {
  for (const args of [[], ['--@moabualruz:registry=https://registry.npmjs.org/'], [`--@moabualruz:registry=${hosted}`]]) {
    const r = dryRun('core', { RICE_UI_PUBLISH: '1', npm_config_registry: hosted }, args);
    assert.notEqual(r.status, 0, args.join(' '));
    assert.match(text(r), /publish-guard: refusing to publish: publish through scripts\/publish-package\.mjs/, args.join(' '));
  }
});

test('the guard also checks what it is handed: a forged target must be hosted and equal the registry npm was given', () => {
  const marked = (env) => dryRun('core', { RICE_UI_PUBLISH: '1', ...env });
  assert.equal(allowed(marked({ RICE_UI_PUBLISH_TARGET: hosted, npm_config_registry: hosted })), true);
  for (const env of [
    { RICE_UI_PUBLISH_TARGET: npmjs, npm_config_registry: npmjs },
    { RICE_UI_PUBLISH_TARGET: group, npm_config_registry: group },
    { RICE_UI_PUBLISH_TARGET: hosted, npm_config_registry: npmjs },
    { RICE_UI_PUBLISH_TARGET: hosted, npm_config_registry: hosted, RICE_UI_PUBLISH_REGISTRY: 'http://127.0.0.1:10/repository/npm-hosted/' },
  ]) {
    const r = marked(env);
    assert.notEqual(r.status, 0, JSON.stringify(env));
    assert.match(text(r), /publish-guard: refusing to publish/, JSON.stringify(env));
  }
});

test('the wrapper publishes to the operator registry whatever the ambient settings say (dry run, real npm, the target npm prints is checked)', () => {
  const hostile = [
    {},
    { [scope]: npmjs },
    { [scope]: group },
    { npm_config_registry: npmjs },
    { NPM_CONFIG_REGISTRY: npmjs },
    { NPM_CONFIG_REGISTRY: npmjs, [scope]: npmjs, npm_config_registry: group },
  ];
  for (const env of hostile) {
    const r = publish(env);
    assert.equal(r.status, 0, `${JSON.stringify(env)}\n${text(r)}`);
    assert.equal(allowed(r), true, JSON.stringify(env));
    assert.match(text(r), new RegExp(`Publishing to ${hosted.replaceAll('.', '\\.')} `), JSON.stringify(env));
  }
});

test('a user npmrc that maps the scope to the group cannot redirect a wrapper publish', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rice-ui-publish-guard-'));
  try {
    const userconfig = join(dir, 'user.npmrc');
    writeFileSync(userconfig, `@moabualruz:registry=${group}\nregistry=${npmjs}\n`);
    const r = publish({ npm_config_userconfig: userconfig });
    assert.equal(r.status, 0, text(r));
    assert.match(text(r), new RegExp(`Publishing to ${hosted.replaceAll('.', '\\.')} `));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the wrapper refuses the public npm registry, an unset one, the group and a malformed one, however spelled', () => {
  for (const registry of [
    npmjs,
    'https://REGISTRY.NPMJS.ORG/',
    'https://registry.npmjs.org./repository/npm-hosted/',
    'https://registry.npmjs.com/',
    'https://registry.yarnpkg.com/',
    group,
    `${hosted}?x=1`,
    `${hosted}#f`,
    'http://someone@127.0.0.1:9/repository/npm-hosted/',
    'ftp://127.0.0.1:9/repository/npm-hosted/',
    'not a url',
    '',
  ]) {
    const r = publish({ RICE_UI_PUBLISH_REGISTRY: registry });
    assert.notEqual(r.status, 0, JSON.stringify(registry));
    assert.match(text(r), /publish-package: refusing to publish/, JSON.stringify(registry));
  }
  const unset = wrapped(['core', '--dry-run'], { RICE_UI_PUBLISH: '1' });
  assert.notEqual(unset.status, 0);
  assert.match(text(unset), /publish-package: refusing to publish/);
});

test('the wrapper takes no npm flags and only the four packages', () => {
  for (const args of [[], ['nope'], ['core', '--tag', 'next'], ['core', '--@moabualruz:registry=https://registry.npmjs.org/'], ['core', '--dry-run', '--dry-run'], ['--dry-run']]) {
    const r = wrapped(args, { RICE_UI_PUBLISH: '1', RICE_UI_PUBLISH_REGISTRY: hosted });
    assert.equal(r.status, 2, args.join(' '));
    assert.match(text(r), /usage: /, args.join(' '));
  }
});

test('the wrapper still needs RICE_UI_PUBLISH=1: the guard refuses without it', () => {
  const r = wrapped(['core', '--dry-run'], { RICE_UI_PUBLISH_REGISTRY: hosted });
  assert.notEqual(r.status, 0);
  assert.match(text(r), /publish-guard: refusing to publish\. Set RICE_UI_PUBLISH=1/);
});
