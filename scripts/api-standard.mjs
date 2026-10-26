import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { parse } from 'yaml';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contractRoot = join(root, 'contracts/rice-contracts');
const profilePath = join(contractRoot, 'api-standard/v1');
const specPath = join(root, 'packages/core/test/fixtures/items.openapi.yaml');
const routePath = join(root, 'packages/core/test/fixtures/api-standard.routes.json');
const pinnedRevision = 'b964b4e479ae5c4f90d75c424504aad66296f409';
const methods = new Set(['get', 'head', 'post', 'put', 'patch', 'delete']);

const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

export function validateOwnedRoutes({ revision, sums, manifest, spec }) {
  const profileDigest = createHash('sha256').update(sums).digest('hex');
  if (revision.trim() !== pinnedRevision) throw new Error('api-standard: rice-contracts revision is not pinned');
  if (manifest.profileVersion !== '1.0.0' || manifest.profileDigest !== profileDigest) throw new Error('api-standard: owned route manifest has a stale profile binding');
  if (spec.openapi !== '3.1.2') throw new Error('api-standard: owned API must use OpenAPI 3.1.2');

  const expected = new Map();
  for (const [path, pathItem] of Object.entries(spec.paths ?? {})) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!methods.has(method)) continue;
      const key = `${method.toUpperCase()} ${path}`;
      if (expected.has(key)) throw new Error(`api-standard: duplicate OpenAPI route ${key}`);
      expected.set(key, {
        mount: 'packages/core/test/fixtures/items.openapi.yaml',
        transport: operation['x-rice-operation-class'] === 'stream' ? 'sse' : 'http',
        method: method.toUpperCase(),
        path,
        enabledWhen: 'core client fixture',
        operationClass: operation['x-rice-operation-class'],
        cacheClass: operation['x-rice-cache-class'],
        operationId: operation.operationId,
      });
    }
  }
  const actual = new Map();
  for (const route of manifest.routes ?? []) {
    const key = `${route.method} ${route.path}`;
    if (actual.has(key)) throw new Error(`api-standard: duplicate route inventory entry ${key}`);
    actual.set(key, route);
  }
  if (actual.size !== expected.size) throw new Error('api-standard: owned route inventory does not cover the OpenAPI document');
  for (const [key, route] of expected) {
    if (!isDeepStrictEqual(actual.get(key), route)) throw new Error(`api-standard: route inventory differs from OpenAPI: ${key}`);
  }
}

function run(command, args, cwd, env = process.env) {
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit' });
  if (result.error) {
    console.error(`api-standard: could not start ${command}: ${result.error.code ?? 'spawn-error'}`);
    return 1;
  }
  if (result.status !== 0) {
    console.error(`api-standard: ${command} failed (${result.signal ?? result.status ?? 'unknown'})`);
    return result.status ?? 1;
  }
  return 0;
}

export function checkOwnedRoutes() {
  validateOwnedRoutes({
    revision: readFileSync(join(contractRoot, 'REVISION'), 'utf8'),
    sums: readFileSync(join(profilePath, 'SHA256SUMS')),
    manifest: json(routePath),
    spec: parse(readFileSync(specPath, 'utf8')),
  });
}

export function runApiStandard({ spawn = spawnSync } = {}) {
  checkOwnedRoutes();
  const npmInstall = spawn('npm', ['ci', '--prefix', profilePath, '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit' });
  if (npmInstall.error || npmInstall.status !== 0) {
    console.error(`api-standard: npm install failed (${npmInstall.error?.code ?? npmInstall.signal ?? npmInstall.status ?? 'unknown'})`);
    return npmInstall.status ?? 1;
  }
  const env = { ...process.env, GOMAXPROCS: '2', GOTOOLCHAIN: 'go1.27.2' };
  delete env.GOFLAGS;
  const profileCheck = spawn('go', ['run', './tools/apistandardcheck', '--root', '.'], { cwd: contractRoot, env, stdio: 'inherit' });
  if (profileCheck.error || profileCheck.status !== 0) {
    console.error(`api-standard: shared profile check failed (${profileCheck.error?.code ?? profileCheck.signal ?? profileCheck.status ?? 'unknown'})`);
    return profileCheck.status ?? 1;
  }
  const spectral = join(profilePath, 'node_modules/.bin/spectral');
  const lint = spawn(spectral, ['lint', '--ruleset', join(profilePath, 'spectral.yaml'), '--fail-severity', 'error', '--fail-on-unmatched-globs', specPath], {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
  });
  if (lint.error || lint.status !== 0) {
    console.error(`api-standard: consumer OpenAPI conformance failed (${lint.error?.code ?? lint.signal ?? lint.status ?? 'unknown'})`);
    return lint.status ?? 1;
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = runApiStandard();
