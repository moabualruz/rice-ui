import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { checkCache, prepareCache } from './npm-download-cache.mjs';

const npm = process.env.npm_execpath ?? realpathSync(join(dirname(process.execPath), 'npm'));
const cleanEnvironment = () =>
  Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:npm_config_|NODE_AUTH_TOKEN$|NPM_TOKEN$|GITHUB_TOKEN$|GH_TOKEN$|NODE_OPTIONS$|RICE_UI_)/i.test(name)));
const sha512 = (bytes) => `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
const readPairs = (file) =>
  Object.fromEntries(
    readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const at = line.indexOf('=');
        return [line.slice(0, at), line.slice(at + 1)];
      }),
  );

async function nativeInstall(cwd, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [npm, 'ci'], {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (part) => {
      output += part;
    });
    child.stderr.on('data', (part) => {
      output += part;
    });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, output }));
  });
}

test('native npm clean jobs reuse only download content without changing lock, integrity, lifecycle or audits', {
  timeout: 60_000,
}, async (t) => {
  const root = mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), 'rice-ui-npm-cache-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'source');
  mkdirSync(join(source, 'package'), { recursive: true });
  writeFileSync(
    join(source, 'package/package.json'),
    JSON.stringify({
      name: 'rice-cache-fixture',
      version: '1.0.0',
      main: 'index.cjs',
    }),
  );
  const installedBytes = 'module.exports = "verified native cache fixture";\n';
  writeFileSync(join(source, 'package/index.cjs'), installedBytes);
  const archive = join(root, 'fixture.tgz');
  const packed = spawnSync('tar', ['-czf', archive, '-C', source, 'package']);
  assert.equal(packed.status, 0, 'native tar fixture packing failed');
  const tarball = readFileSync(archive);
  const integrity = sha512(tarball);
  const counts = { tarballGETs: 0, auditPOSTs: 0, unexpected: 0 };
  let corrupt = false;
  const server = createServer((request, response) => {
    if (request.method === 'GET' && request.url === '/rice-cache-fixture/-/rice-cache-fixture-1.0.0.tgz') {
      counts.tarballGETs++;
      response.writeHead(200, {
        'content-type': 'application/octet-stream',
        'cache-control': 'public, max-age=31536000, immutable',
      });
      response.end(corrupt ? Buffer.from('invalid integrity fixture') : tarball);
    } else if (request.method === 'POST' && request.url === '/-/npm/v1/security/advisories/bulk') {
      counts.auditPOSTs++;
      request.resume();
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('{}');
    } else {
      counts.unexpected++;
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const registry = `http://127.0.0.1:${server.address().port}/`;
  const lock = JSON.stringify({
    name: 'rice-cache-consumer',
    version: '1.0.0',
    lockfileVersion: 3,
    requires: true,
    packages: {
      '': {
        name: 'rice-cache-consumer',
        version: '1.0.0',
        dependencies: { 'rice-cache-fixture': '1.0.0' },
      },
      'node_modules/rice-cache-fixture': {
        version: '1.0.0',
        resolved: `${registry}rice-cache-fixture/-/rice-cache-fixture-1.0.0.tgz`,
        integrity,
      },
    },
  });
  const snapshot = join(root, 'provider-snapshot');
  mkdirSync(snapshot);
  const runJob = async (name, restore, allowFailure = false) => {
    const job = join(root, name);
    const workspace = join(job, 'workspace');
    const home = join(job, 'home');
    const temp = join(job, 'temp');
    mkdirSync(join(workspace, '.github/workflows'), { recursive: true });
    mkdirSync(home);
    mkdirSync(temp);
    writeFileSync(
      join(workspace, 'package.json'),
      JSON.stringify({
        name: 'rice-cache-consumer',
        version: '1.0.0',
        private: true,
        dependencies: { 'rice-cache-fixture': '1.0.0' },
        scripts: {
          preinstall: 'node lifecycle.cjs preinstall',
          postinstall: 'node lifecycle.cjs postinstall',
        },
      }),
    );
    writeFileSync(join(workspace, 'lifecycle.cjs'), 'require("node:fs").appendFileSync("lifecycle.log",process.argv[2]+"\\n");\n');
    writeFileSync(join(workspace, 'package-lock.json'), lock);
    writeFileSync(join(workspace, '.github/workflows/ci.yml'), 'name: native-cache-fixture\n');
    const output = join(job, 'outputs');
    const environment = join(job, 'environment');
    writeFileSync(output, '');
    writeFileSync(environment, '');
    const env = {
      ...cleanEnvironment(),
      HOME: home,
      USERPROFILE: home,
      XDG_CONFIG_HOME: home,
      GITHUB_WORKSPACE: workspace,
      RUNNER_TEMP: temp,
      GITHUB_OUTPUT: output,
      GITHUB_ENV: environment,
      NPM_CONFIG_USERCONFIG: join(job, 'absent-user.npmrc'),
      NPM_CONFIG_GLOBALCONFIG: join(job, 'absent-global.npmrc'),
      NPM_CONFIG_REGISTRY: registry,
      NPM_CONFIG_AUDIT: 'true',
      NPM_CONFIG_IGNORE_SCRIPTS: 'false',
      NPM_CONFIG_FETCH_RETRIES: '0',
      NPM_CONFIG_UPDATE_NOTIFIER: 'false',
      NPM_CONFIG_FUND: 'false',
      RICE_UI_NPM_CACHE_TEST_SANDBOX: registry,
    };
    assert.match(env.NPM_CONFIG_REGISTRY, /^http:\/\/127\.0\.0\.1:\d+\/$/, 'native fixture refuses a live registry');
    assert.equal(env.RICE_UI_NPM_CACHE_TEST_SANDBOX, registry, 'native fixture sandbox mismatch');
    assert.equal(existsSync(join(workspace, 'node_modules')), false, 'each job starts without node_modules');
    const plan = prepareCache(env);
    const outputs = readPairs(output);
    assert.equal(outputs.path, plan.path);
    assert.equal(outputs.key, plan.key);
    if (restore)
      cpSync(join(snapshot, '_cacache'), join(workspace, outputs.path), {
        recursive: true,
      });
    const before = { ...counts };
    const result = await nativeInstall(workspace, {
      ...env,
      ...readPairs(environment),
    });
    const observed = {
      tarballGETs: counts.tarballGETs - before.tarballGETs,
      auditPOSTs: counts.auditPOSTs - before.auditPOSTs,
    };
    if (!allowFailure) {
      assert.equal(result.status, 0, result.output);
      assert.equal(readFileSync(join(workspace, 'package-lock.json'), 'utf8'), lock, 'npm ci must not rewrite the lock');
      assert.equal(readFileSync(join(workspace, 'node_modules/rice-cache-fixture/index.cjs'), 'utf8'), installedBytes);
      assert.equal(readFileSync(join(workspace, 'lifecycle.log'), 'utf8'), 'preinstall\npostinstall\n', 'lifecycle scripts remain enabled');
      assert.equal(observed.auditPOSTs, 1, 'security audit remains enabled on cold and warm jobs');
    }
    return { plan, observed, result };
  };
  const cold = await runJob('cold', false);
  writeFileSync(join(cold.plan.cache, '.npmrc'), 'synthetic-credential-sentinel');
  mkdirSync(join(cold.plan.cache, '_logs'), { recursive: true });
  writeFileSync(join(cold.plan.cache, '_logs/sentinel'), 'synthetic-log-sentinel');
  checkCache(cold.plan.cache);
  cpSync(cold.plan.content, join(snapshot, '_cacache'), { recursive: true });
  assert.deepEqual(readdirSync(snapshot), ['_cacache'], 'provider exports content only, not config or logs');
  const warm = await runJob('warm', true);
  const fallback = await runJob('cold-fallback', false);
  corrupt = true;
  const invalid = await runJob('invalid-integrity', false, true);
  t.diagnostic(
    JSON.stringify({
      cold: cold.observed,
      warm: warm.observed,
      coldFallback: fallback.observed,
      invalidIntegrityExit: invalid.result.status,
    }),
  );
  assert.equal(cold.observed.tarballGETs, 1);
  assert.equal(warm.plan.key, cold.plan.key, 'isolated jobs with identical inputs share a provider key');
  assert.equal(warm.plan.path, cold.plan.path, 'provider archive path must be stable across isolated jobs');
  assert.notEqual(warm.plan.cache, cold.plan.cache, 'jobs never share a mutable cache directory');
  assert.equal(fallback.observed.tarballGETs, 1, 'cache miss retains the native cold install');
  assert.notEqual(invalid.result.status, 0, 'native npm must reject bytes that do not match lock integrity');
  assert.match(invalid.result.output, /EINTEGRITY/);
  assert.equal(counts.unexpected, 0, 'no metadata fallback or unexpected endpoint was requested');
  assert.equal(warm.observed.tarballGETs, 0, 'restored download content must eliminate the second job tarball GET');
});

test('cache validation fails closed without printing malformed metadata bytes', (t) => {
  const root = mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), 'rice-ui-npm-cache-check-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '_cacache/index-v5/fixture'), { recursive: true });
  writeFileSync(join(root, '_cacache/index-v5/fixture/entry'), 'checksum\tSYNTHETIC_CREDENTIAL_VALUE\n');
  const result = spawnSync(process.execPath, [new URL('./npm-download-cache.mjs', import.meta.url).pathname, 'check'], {
    env: { ...cleanEnvironment(), NPM_CONFIG_CACHE: root },
    encoding: 'utf8',
  });
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /SYNTHETIC/);
});

test('cache export refuses credential-bearing index headers and URLs', (t) => {
  const root = mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), 'rice-ui-npm-cache-export-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '_cacache/index-v5/fixture'), { recursive: true });
  const index = join(root, '_cacache/index-v5/fixture/entry');
  for (const record of [
    { metadata: { reqHeaders: { authorization: 'synthetic-fixture' } } },
    { metadata: { reqHeaders: { 'x-api-key': 'synthetic-fixture' } } },
    { metadata: { resHeaders: { 'set-cookie': 'synthetic-fixture' } } },
    {
      metadata: {
        url: 'https://example.invalid/archive.tgz?token=synthetic-fixture',
      },
    },
    {
      key: 'make-fetch-happen:request-cache:https://synthetic-user:synthetic-password@example.invalid/archive.tgz',
    },
  ]) {
    writeFileSync(index, `checksum\t${JSON.stringify(record)}\n`);
    assert.throws(() => checkCache(root), /credential-bearing cache/);
  }
  mkdirSync(join(root, '_cacache/_logs'));
  assert.throws(() => checkCache(root), /unexpected cache content/);
});

test('cache export refuses unsupported metadata and header-map shapes', (t) => {
  const root = mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), 'rice-ui-npm-cache-shapes-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '_cacache/index-v5/fixture'), { recursive: true });
  for (const metadata of ['synthetic-fixture', [], { reqHeaders: 'Authorization: synthetic-fixture' }, { resHeaders: ['synthetic-fixture'] }]) {
    writeFileSync(join(root, '_cacache/index-v5/fixture/entry'), `checksum\t${JSON.stringify({ metadata })}\n`);
    assert.throws(() => checkCache(root), /refused/);
  }
});

test('cache export refuses signed query URLs including redirect and link metadata', (t) => {
  const root = mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), 'rice-ui-npm-cache-urls-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '_cacache/index-v5/fixture'), { recursive: true });
  for (const metadata of [
    { url: 'https://example.invalid/archive.tgz?sig=synthetic-fixture' },
    { resHeaders: { location: 'https://example.invalid/archive.tgz?Signature=synthetic-fixture' } },
    { resHeaders: { link: '<https://example.invalid/archive.tgz?sig=synthetic-fixture>; rel="next"' } },
  ]) {
    writeFileSync(join(root, '_cacache/index-v5/fixture/entry'), `checksum\t${JSON.stringify({ metadata })}\n`);
    assert.throws(() => checkCache(root), /refused/);
  }
});

test('provider keys bind runtime, platform configuration and lock while job writers stay isolated', (t) => {
  const root = mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), 'rice-ui-npm-cache-key-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const prepare = (name, lock = '{"lockfileVersion":3}\n', platform = 'platform-image: fixture-a\n') => {
    const workspace = join(root, name);
    mkdirSync(join(workspace, '.github/workflows'), { recursive: true });
    writeFileSync(join(workspace, 'package-lock.json'), lock);
    writeFileSync(join(workspace, '.github/workflows/ci.yml'), platform);
    writeFileSync(join(workspace, 'outputs'), '');
    writeFileSync(join(workspace, 'environment'), '');
    const env = {
      ...cleanEnvironment(),
      GITHUB_WORKSPACE: workspace,
      GITHUB_OUTPUT: join(workspace, 'outputs'),
      GITHUB_ENV: join(workspace, 'environment'),
    };
    const plan = prepareCache(env);
    assert.equal(readPairs(env.GITHUB_ENV).NPM_CONFIG_CACHE, plan.cache);
    return plan;
  };
  const first = prepare('first');
  const second = prepare('second');
  assert.equal(first.key, second.key);
  assert.equal(first.path, second.path);
  assert.notEqual(first.cache, second.cache);
  assert.match(first.key, new RegExp(`^rice-ui-npm-content-v1-${process.platform}-${process.arch}-node${process.versions.node}-npm[0-9.]+-[a-f0-9]{64}-[a-f0-9]{64}$`));
  const changedLock = prepare('third', '{"lockfileVersion":3,"changed":true}\n');
  assert.notEqual(changedLock.key, first.key);
  assert.notEqual(prepare('fourth', '{"lockfileVersion":3}\n', 'platform-image: fixture-b\n').key, first.key);
  assert.throws(() => prepareCache({ GITHUB_WORKSPACE: '' }), /invalid GITHUB_WORKSPACE/);
});
