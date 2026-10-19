import { describe, expect, test } from 'vitest';

import { isRedactedSecret, isSecretRef, parseSecretRef, secretRefText } from './secretRef.js';

const fixture = (name: string) => import(`../test/fixtures/config/${name}.json`, { with: { type: 'json' } }).then((m) => m.default);

describe('parseSecretRef against the contract normalizer fixtures', () => {
  test.each(['secret-ref-openbao-canonical', 'secret-ref-bao-alias', 'secret-ref-sops-alias', 'secret-ref-env', 'secret-ref-file-object', 'secret-ref-stdin'])(
    '%s',
    async (name) => {
      const f = await fixture(name);
      const got = parseSecretRef(f.input);
      expect(got).toBeDefined();
      expect(got?.scheme).toBe(f.scheme);
      expect(got?.canonical).toBe(f.canonical);
      expect(got?.aliasOf).toBe(f.aliasOf);
      expect(got?.deprecated).toBe(f.deprecated);
    },
  );
});

describe('parseSecretRef', () => {
  test.each([
    ['openbao://kv/example/forge#token', 'openbao'],
    ['openbao://kv/a/b/c#field.name-1', 'openbao'],
    ['env:RICE_REVIEW_TOKEN', 'env'],
    ['env:_PRIVATE', 'env'],
    ['file:secrets/forge.pw', 'file'],
    ['file:/run/secrets/x', 'file'],
    ['stdin', 'stdin'],
    ['stdin:forge-password', 'stdin'],
  ])('accepts %s as %s', (input, scheme) => {
    expect(parseSecretRef(input)?.scheme).toBe(scheme);
  });

  test.each([
    '',
    ' ',
    'hunter2',
    'plain-token-value',
    'ghp_0123456789abcdefghijklmnopqrstuvwxyz',
    'openbao://kv#field',
    'openbao://KV/path#field',
    'openbao://kv/path',
    'openbao://kv/path#',
    'openbao://kv/pa th#field',
    'vault://kv/path#field',
    'env:lowercase',
    'env:',
    'file:',
    'file:with space',
    'file:path#fragment',
    'stdin:Upper',
    'stdin:',
    'STDIN',
    'bao:kv/path#field',
    'http://example.test/x',
  ])('rejects %j', (input) => {
    expect(parseSecretRef(input)).toBeUndefined();
    expect(isSecretRef(input)).toBe(false);
  });

  test.each([
    null,
    undefined,
    3,
    true,
    [],
    ['env:X'],
    {},
    { ref: 'env:X', permissionCheck: true },
    { ref: 'file:x' },
    { ref: 'file:x', permissionCheck: 'yes' },
    { ref: 'file:x', permissionCheck: true, extra: 1 },
  ])('rejects the non-string value %j', (input) => {
    expect(parseSecretRef(input)).toBeUndefined();
  });

  test('a file object keeps its permission flag; the string form implies the check', () => {
    expect(parseSecretRef({ ref: 'file:a/b', permissionCheck: false })).toMatchObject({ scheme: 'file', permissionCheck: false });
    expect(parseSecretRef('file:a/b')).toMatchObject({ permissionCheck: true });
  });
});

describe('redacted secrets and the text safe to show', () => {
  test('a redacted record is recognized only with exactly a reference and the marker', () => {
    expect(isRedactedSecret({ ref: 'env:X', redaction: 'redacted' })).toBe(true);
    expect(isRedactedSecret({ ref: { ref: 'file:x', permissionCheck: true }, redaction: 'redacted' })).toBe(true);
    expect(isRedactedSecret({ ref: 'env:X', redaction: 'visible' })).toBe(false);
    expect(isRedactedSecret({ ref: 'plain', redaction: 'redacted' })).toBe(false);
    expect(isRedactedSecret({ ref: 'env:X', redaction: 'redacted', value: 'oops' })).toBe(false);
    expect(isRedactedSecret(null)).toBe(false);
    expect(isRedactedSecret('env:X')).toBe(false);
  });

  test('secretRefText returns the canonical reference and never a raw value', () => {
    expect(secretRefText('bao://kv/a/b#c')).toBe('openbao://kv/a/b#c');
    expect(secretRefText({ ref: 'sops://kv/a/b#c', redaction: 'redacted' })).toBe('openbao://kv/a/b#c');
    expect(secretRefText('hunter2')).toBeUndefined();
    expect(secretRefText('')).toBeUndefined();
    expect(secretRefText(42)).toBeUndefined();
    expect(secretRefText({ ref: 'hunter2', redaction: 'redacted' })).toBeUndefined();
  });

  test('the contract fixtures: the invalid raw-value documents carry a value that is not a reference', async () => {
    const explain = await fixture('invalid-explain-secret-plain-value');
    expect(secretRefText(explain.value)).toBeUndefined();
    const envelope = await fixture('invalid-envelope-raw-secret-value');
    expect(secretRefText(envelope.values.forge.apiToken)).toBeUndefined();
    const ok = await fixture('envelope-team-with-secret-ref');
    expect(secretRefText(ok.values.forge.apiToken)).toBe('openbao://kv/example/forge#token');
    const redacted = await fixture('explain-secret-redacted');
    expect(secretRefText(redacted.value)).toBe('openbao://kv/example/forge#token');
  });
});
