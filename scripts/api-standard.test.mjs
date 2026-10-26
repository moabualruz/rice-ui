import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { validateOwnedRoutes } from './api-standard.mjs';

const contractRoot = new URL('../contracts/rice-contracts/', import.meta.url);
const profileRoot = new URL('../contracts/rice-contracts/api-standard/v1/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('../packages/core/test/fixtures/api-standard.routes.json', import.meta.url), 'utf8'));
const spec = parse(readFileSync(new URL('../packages/core/test/fixtures/items.openapi.yaml', import.meta.url), 'utf8'));
const revision = readFileSync(new URL('REVISION', contractRoot), 'utf8');
const sums = readFileSync(new URL('SHA256SUMS', profileRoot));

const input = () => ({ revision, sums, manifest: structuredClone(manifest), spec: structuredClone(spec) });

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

test('the vendored contracts source is pinned before profile conformance runs', () => {
  const candidate = input();
  candidate.revision = 'unreviewed';
  assert.throws(() => validateOwnedRoutes(candidate), /revision is not pinned/);
});
