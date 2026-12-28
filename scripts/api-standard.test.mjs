import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { goToolchain, ownedFixtureMounts, validateOwnedRoutes } from './api-standard.mjs';

const contractRoot = new URL('../contracts/rice-contracts/', import.meta.url);
const profileRoot = new URL('../contracts/rice-contracts/api-standard/v1/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('../packages/core/test/fixtures/api-standard.routes.json', import.meta.url), 'utf8'));
const spec = parse(readFileSync(new URL('../packages/core/test/fixtures/items.openapi.yaml', import.meta.url), 'utf8'));
const revision = readFileSync(new URL('REVISION', contractRoot), 'utf8');
const sums = readFileSync(new URL('SHA256SUMS', profileRoot));

const input = () => ({
  revision,
  sums,
  manifest: structuredClone(manifest),
  spec: structuredClone(spec),
  adoptionSpec: JSON.parse(readFileSync(new URL('../fixtures/adoption/shared/api.json', import.meta.url), 'utf8')),
  fixtureMounts: structuredClone(ownedFixtureMounts(manifest)),
});

test('the owned route inventory matches its pinned profile and OpenAPI contract', () => {
  assert.doesNotThrow(() => validateOwnedRoutes(input()));
});

test('the owned route inventory accepts routes with reordered JSON properties', () => {
  const candidate = input();
  candidate.manifest.routes = candidate.manifest.routes.map((route) => Object.fromEntries(Object.entries(route).reverse()));
  assert.doesNotThrow(() => validateOwnedRoutes(candidate));
});

test('the owned route inventory rejects a stale profile digest', () => {
  const candidate = input();
  candidate.manifest.profileDigest = '0'.repeat(64);
  assert.throws(() => validateOwnedRoutes(candidate), /stale profile binding/);
});

test('the owned route inventory rejects missing or divergent operations', () => {
  const missing = input();
  missing.manifest.routes = [];
  assert.throws(() => validateOwnedRoutes(missing), /does not cover/);

  const divergent = input();
  divergent.manifest.routes[0].operationId = 'notListItems';
  assert.throws(() => validateOwnedRoutes(divergent), /differs from OpenAPI/);
});

test('the owned HTTP fixture mounts are covered across core, node, and adoption', () => {
  assert.doesNotThrow(() => validateOwnedRoutes(input()));
});

test('the adoption OpenAPI document covers its normal fixture routes with the pinned profile', () => {
  const missingRoute = input();
  delete missingRoute.adoptionSpec.paths['/api/v1/items'];
  assert.throws(() => validateOwnedRoutes(missingRoute), /adoption API document does not cover/);

  const wrongProfile = input();
  wrongProfile.adoptionSpec.paths['/api/v1/items'].get['x-rice-profile-version'] = '0.1.0';
  assert.throws(() => validateOwnedRoutes(wrongProfile), /adoption API operation does not use the pinned profile/);
});

test('the owned HTTP fixture mount inventory rejects missing and uncovered mounts', () => {
  const missing = input();
  missing.fixtureMounts = missing.fixtureMounts.filter((fixture) => fixture.mount !== 'fixtures/node/check.mjs');
  assert.throws(() => validateOwnedRoutes(missing), /missing fixture mount inventory: fixtures\/node\/check\.mjs/);

  const missingRoute = input();
  missingRoute.fixtureMounts.find((fixture) => fixture.mount === 'fixtures/node/check.mjs').routes = missingRoute.fixtureMounts
    .find((fixture) => fixture.mount === 'fixtures/node/check.mjs')
    .routes.filter((route) => route.path !== '/api/v1/items');
  assert.throws(() => validateOwnedRoutes(missingRoute), /missing fixture mount: fixtures\/node\/check\.mjs: GET \/api\/v1\/items/);

  const uncovered = input();
  uncovered.fixtureMounts
    .find((fixture) => fixture.mount === 'fixtures/adoption/stub.mjs')
    .routes.push({
      method: 'GET',
      path: '/api/v1/uncovered',
      transport: 'http',
      scope: 'normal',
    });
  assert.throws(() => validateOwnedRoutes(uncovered), /uncovered fixture mount: fixtures\/adoption\/stub\.mjs: GET \/api\/v1\/uncovered/);
});

test('deliberately malformed fixture modes are scoped as negative tests', () => {
  const candidate = input();
  candidate.fixtureMounts
    .find((fixture) => fixture.mount === 'fixtures/node/check.mjs')
    .routes.push({
      method: 'GET',
      path: '/api/v1/items',
      transport: 'http',
      scope: 'negative',
      test: 'malformed route negative test',
    });
  assert.doesNotThrow(() => validateOwnedRoutes(candidate));

  const unscoped = input();
  unscoped.fixtureMounts
    .find((fixture) => fixture.mount === 'fixtures/node/check.mjs')
    .routes.push({
      method: 'GET',
      path: '/api/v1/malformed',
      transport: 'http',
    });
  assert.throws(() => validateOwnedRoutes(unscoped), /fixture mount requires an explicit scope/);
});

test('the public just recipe delegates to the canonical API standard checker', () => {
  const justfile = readFileSync(new URL('../justfile', import.meta.url), 'utf8');
  assert.match(justfile, /^api-standard-check:\n {4}node scripts\/api-standard\.mjs$/m);
});

test('the vendored contracts source is pinned before profile conformance runs', () => {
  const candidate = input();
  candidate.revision = 'unreviewed';
  assert.throws(() => validateOwnedRoutes(candidate), /revision is not pinned/);
});

test('the checker runs with the Go version of the vendored contracts', () => {
  assert.equal(goToolchain('module example.test/m\n\ngo 1.27.5\n\nrequire (\n'), 'go1.27.5');
  assert.match(goToolchain(readFileSync(new URL('go.mod', contractRoot), 'utf8')), /^go\d+\.\d+\.\d+$/);
  assert.throws(() => goToolchain('module example.test/m\n\ngo 1.27\n'), /no exact Go version/);
});
