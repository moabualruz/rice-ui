import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { parse } from 'yaml';
import { ADOPTION_HTTP_MOUNTS } from '../fixtures/adoption/stub.mjs';
import { NODE_HTTP_MOUNTS } from '../fixtures/node/check.mjs';
import { sourceRevision } from './vendor-rice-contracts.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contractRoot = join(root, 'contracts/rice-contracts');
const profilePath = join(contractRoot, 'api-standard/v1');
const specPath = join(root, 'packages/core/test/fixtures/items.openapi.yaml');
const adoptionSpecPath = join(root, 'fixtures/adoption/shared/api.json');
const routePath = join(root, 'packages/core/test/fixtures/api-standard.routes.json');
const pinnedRevision = sourceRevision(readFileSync(join(root, 'vendir.lock.yml')));
const methods = new Set(['get', 'head', 'post', 'put', 'patch', 'delete']);

const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

export function ownedFixtureMounts(manifest) {
  return [
    {
      mount: 'packages/core/test/stub-server.ts',
      routes: (manifest.routes ?? []).map(({ method, path, transport }) => ({ method, path, transport, scope: 'normal' })),
    },
    { mount: 'fixtures/node/check.mjs', routes: NODE_HTTP_MOUNTS.map((route) => ({ ...route })) },
    { mount: 'fixtures/adoption/stub.mjs', routes: ADOPTION_HTTP_MOUNTS.map((route) => ({ ...route })) },
  ];
}

function validateFixtureMounts({ fixtureMounts, expected, actual }) {
  const requiredMounts = ['packages/core/test/stub-server.ts', 'fixtures/node/check.mjs', 'fixtures/adoption/stub.mjs'];
  const sourceRoutes = new Map([
    [requiredMounts[0], [...actual.values()].map(({ method, path, transport }) => ({ method, path, transport, scope: 'normal' }))],
    [requiredMounts[1], NODE_HTTP_MOUNTS],
    [requiredMounts[2], ADOPTION_HTTP_MOUNTS],
  ]);
  const mounts = new Map();
  for (const fixture of fixtureMounts ?? []) {
    if (!fixture || typeof fixture.mount !== 'string' || !sourceRoutes.has(fixture.mount) || !Array.isArray(fixture.routes) || mounts.has(fixture.mount)) {
      throw new Error('api-standard: invalid or duplicate fixture mount inventory');
    }
    mounts.set(fixture.mount, fixture.routes);
  }
  for (const mount of requiredMounts) {
    if (!mounts.has(mount) || mounts.get(mount).length === 0) throw new Error(`api-standard: missing fixture mount inventory: ${mount}`);
  }
  for (const [mount, routes] of mounts) {
    const keys = new Set();
    for (const route of routes) {
      const key = `${route.method} ${route.path}`;
      const scopedKey = `${route.scope} ${key}`;
      if (keys.has(scopedKey)) throw new Error(`api-standard: duplicate fixture mount: ${mount}: ${key}`);
      keys.add(scopedKey);
      if (route.scope === 'negative') {
        if (typeof route.test !== 'string' || route.test.length === 0) throw new Error(`api-standard: negative fixture mount must name its test: ${mount}: ${key}`);
        continue;
      }
      if (route.scope !== 'normal' && route.scope !== 'fixture-only') throw new Error(`api-standard: fixture mount requires an explicit scope: ${mount}: ${key}`);
      const sourceRoute = sourceRoutes.get(mount).find((candidate) => candidate.method === route.method && candidate.path === route.path);
      if (!sourceRoute || !isDeepStrictEqual(route, sourceRoute)) throw new Error(`api-standard: uncovered fixture mount: ${mount}: ${key}`);
      if (route.scope === 'fixture-only') {
        if (typeof route.reason !== 'string' || route.reason.length === 0) throw new Error(`api-standard: fixture-only mount must state its purpose: ${mount}: ${key}`);
        if (expected.has(key)) throw new Error(`api-standard: fixture-only mount overlaps API conformance: ${mount}: ${key}`);
        continue;
      }
      const operation = expected.get(key);
      if (!operation || operation.transport !== route.transport) throw new Error(`api-standard: uncovered fixture mount: ${mount}: ${key}`);
      if (!actual.has(key)) throw new Error(`api-standard: fixture mount is absent from the owned route inventory: ${mount}: ${key}`);
    }
    for (const sourceRoute of sourceRoutes.get(mount)) {
      if (!routes.some((route) => route.scope !== 'negative' && isDeepStrictEqual(route, sourceRoute))) {
        throw new Error(`api-standard: missing fixture mount: ${mount}: ${sourceRoute.method} ${sourceRoute.path}`);
      }
    }
  }
}

function validateAdoptionSpec(spec) {
  if (spec.openapi !== '3.1.2') throw new Error('api-standard: adoption API must use OpenAPI 3.1.2');
  const routes = new Map();
  for (const [path, pathItem] of Object.entries(spec.paths ?? {})) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!methods.has(method)) continue;
      const key = `${method.toUpperCase()} ${path}`;
      if (routes.has(key)) throw new Error(`api-standard: duplicate adoption API route ${key}`);
      routes.set(key, operation);
    }
  }
  const expected = new Map(ADOPTION_HTTP_MOUNTS.filter(({ scope }) => scope === 'normal').map((route) => [`${route.method} ${route.path}`, route]));
  if (routes.size !== expected.size) throw new Error('api-standard: adoption API document does not cover its normal fixture mounts');
  for (const [key, route] of expected) {
    const operation = routes.get(key);
    if (!operation) throw new Error(`api-standard: adoption API document is missing normal fixture mount ${key}`);
    const expectedClass = route.transport === 'sse' ? 'stream' : 'collection-read';
    if (operation['x-rice-profile-version'] !== '1.0.0' || operation['x-rice-operation-class'] !== expectedClass) {
      throw new Error(`api-standard: adoption API operation does not use the pinned profile: ${key}`);
    }
  }
}

export function validateOwnedRoutes({ revision, sums, manifest, spec, adoptionSpec, fixtureMounts = ownedFixtureMounts(manifest) }) {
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
  validateFixtureMounts({ fixtureMounts, expected, actual });
  validateAdoptionSpec(adoptionSpec);
}

export function checkOwnedRoutes() {
  validateOwnedRoutes({
    revision: readFileSync(join(contractRoot, 'REVISION'), 'utf8'),
    sums: readFileSync(join(profilePath, 'SHA256SUMS')),
    manifest: json(routePath),
    spec: parse(readFileSync(specPath, 'utf8')),
    adoptionSpec: json(adoptionSpecPath),
  });
}

// The vendored contracts name the Go version they need, so that an update of them moves it here too.
export function goToolchain(goMod) {
  const version = /^go (\d+\.\d+\.\d+)$/m.exec(goMod)?.[1];
  if (!version) throw new Error('api-standard: go.mod of the vendored contracts names no exact Go version');
  return `go${version}`;
}

export function runApiStandard({ spawn = spawnSync } = {}) {
  checkOwnedRoutes();
  const npmInstall = spawn('npm', ['ci', '--prefix', profilePath, '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit' });
  if (npmInstall.error || npmInstall.status !== 0) {
    console.error(`api-standard: npm install failed (${npmInstall.error?.code ?? npmInstall.signal ?? npmInstall.status ?? 'unknown'})`);
    return npmInstall.status ?? 1;
  }
  const env = { ...process.env, GOMAXPROCS: '2', GOTOOLCHAIN: goToolchain(readFileSync(join(contractRoot, 'go.mod'), 'utf8')) };
  delete env.GOFLAGS;
  const profileCheck = spawn('go', ['run', './tools/apistandardcheck', '--root', '.'], { cwd: contractRoot, env, stdio: 'inherit' });
  if (profileCheck.error || profileCheck.status !== 0) {
    console.error(`api-standard: shared profile check failed (${profileCheck.error?.code ?? profileCheck.signal ?? profileCheck.status ?? 'unknown'})`);
    return profileCheck.status ?? 1;
  }
  const spectral = join(profilePath, 'node_modules/.bin/spectral');
  const lint = spawn(spectral, ['lint', '--ruleset', join(profilePath, 'spectral.yaml'), '--fail-severity', 'error', '--fail-on-unmatched-globs', specPath, adoptionSpecPath], {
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
