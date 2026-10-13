import assert from 'node:assert/strict';
import test from 'node:test';
import { CATALOG_TARGET, OWNER_DESCRIPTOR, validateOwnerDescriptor } from './federation-owner-proof.mjs';

test('owner proof pins the approved target and exact credential-free descriptor', () => {
  assert.match(CATALOG_TARGET, /^[0-9a-f]{40}$/);
  assert.equal(validateOwnerDescriptor(structuredClone(OWNER_DESCRIPTOR)), true);
  const url = new URL(OWNER_DESCRIPTOR.href);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.username + url.password + url.search + url.hash, '');
  assert.equal(OWNER_DESCRIPTOR.authentication, 'owner');
});

test('owner mapping refuses additional credentials or changed context, owner, protocol and authentication', () => {
  for (const delta of [
    { credential: 'not-a-real-token' },
    { project: 'p2' },
    { object: { kind: 'catalog.project', id: 'p2' } },
    { version: '2' },
    { product: 'rice-edit' },
    { authentication: 'panel' },
    { href: 'http://catalog.example.org/projects/p1/versions/1' },
    { href: `${OWNER_DESCRIPTOR.href}?token=not-a-real-token` },
  ]) {
    assert.throws(() => validateOwnerDescriptor({ ...OWNER_DESCRIPTOR, ...delta }));
  }
});
