import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { normalizeVendoredContracts } from './vendor-rice-contracts.mjs';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

function hasResolved(value) {
  if (Array.isArray(value)) return value.some(hasResolved);
  if (!value || typeof value !== 'object') return false;
  return Object.hasOwn(value, 'resolved') || Object.values(value).some(hasResolved);
}

test('vendored contract normalization removes resolved URLs and refreshes integrity bindings', (t) => {
  const workspaceRoot = mkdtempSync(join(tmpdir(), 'rice-contract-normalize-'));
  t.after(() => rmSync(workspaceRoot, { recursive: true, force: true }));
  const contractDirectory = join(workspaceRoot, 'contracts/rice-contracts');
  const profile = join(contractDirectory, 'api-standard/v1');
  const ownedManifestPath = join(workspaceRoot, 'packages/core/test/fixtures/api-standard.routes.json');
  mkdirSync(profile, { recursive: true });
  mkdirSync(join(workspaceRoot, 'packages/core/test/fixtures'), { recursive: true });
  const originalLock = {
    packages: {
      '': { name: '@moabualruz/api-standard-v1' },
      'node_modules/example': { resolved: 'https://registry.example.invalid/example.tgz', integrity: 'sha512-kept' },
      nested: { dependency: { resolved: 'https://registry.example.invalid/nested.tgz', integrity: 'sha512-also-kept' } },
    },
  };
  writeFileSync(join(profile, 'package-lock.json'), `${JSON.stringify(originalLock, null, 2)}\n`);
  writeFileSync(join(profile, 'spectral.yaml'), 'rules: {}\n');
  writeFileSync(join(profile, 'route-manifest.json'), `${JSON.stringify({ profileDigest: 'stale', routes: [] }, null, 2)}\n`);
  writeFileSync(join(profile, 'route-manifest.sha256'), 'stale\n');
  writeFileSync(ownedManifestPath, `${JSON.stringify({ profileDigest: 'stale', routes: [] }, null, 2)}\n`);

  const revision = 'b'.repeat(40);
  normalizeVendoredContracts({ contractDirectory, workspaceRoot, revision });
  const lock = JSON.parse(readFileSync(join(profile, 'package-lock.json'), 'utf8'));
  assert.equal(hasResolved(lock), false);
  assert.equal(lock.packages['node_modules/example'].integrity, 'sha512-kept');
  assert.equal(lock.packages.nested.dependency.integrity, 'sha512-also-kept');
  assert.equal(readFileSync(join(contractDirectory, 'REVISION'), 'utf8'), `${revision}\n`);

  const sums = readFileSync(join(profile, 'SHA256SUMS'));
  for (const line of sums.toString('utf8').trimEnd().split('\n')) {
    const [expected, path] = [line.slice(0, 64), line.slice(66)];
    assert.equal(hash(readFileSync(join(contractDirectory, path))), expected);
  }
  const routeBytes = readFileSync(join(profile, 'route-manifest.json'));
  const route = JSON.parse(routeBytes);
  assert.equal(route.profileDigest, hash(sums));
  assert.equal(readFileSync(join(profile, 'route-manifest.sha256'), 'utf8'), `${hash(routeBytes)}  api-standard/v1/route-manifest.json\n`);
  assert.equal(JSON.parse(readFileSync(ownedManifestPath, 'utf8')).profileDigest, hash(sums));

  const profileFiles = ['package-lock.json', 'SHA256SUMS', 'route-manifest.json', 'route-manifest.sha256'];
  const before = [...profileFiles.map((name) => readFileSync(join(profile, name))), readFileSync(ownedManifestPath)];
  normalizeVendoredContracts({ contractDirectory, workspaceRoot, revision });
  const after = [...profileFiles.map((name) => readFileSync(join(profile, name))), readFileSync(ownedManifestPath)];
  assert.deepEqual(after, before);
});
