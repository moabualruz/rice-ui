// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

import { ApiError, parseApiErrorObject, serializeApiErrorObject } from './client';

// The golden api/v1 error fixtures of rice-contracts v1.2.0 (see test/fixtures/contracts-v1.2.0/README.md).
const root = new URL('../test/fixtures/contracts-v1.2.0/', import.meta.url);
const read = (dir: string, name: string): unknown => JSON.parse(readFileSync(new URL(`${dir}/${name}`, root), 'utf8'));
const names = (dir: string, prefix: string) => readdirSync(new URL(`${dir}/`, root)).filter((n) => n.startsWith(prefix));

test('the fixture set is the one this test was written for', () => {
  expect(names('valid', 'error-')).toHaveLength(6);
  expect(names('invalid', '')).toHaveLength(17);
});

test.each(names('valid', 'error-'))('golden fixture %s parses and serializes back to the same JSON value', (name) => {
  const wire = read('valid', name) as Record<string, unknown>;
  const parsed = parseApiErrorObject(wire);
  expect(parsed).toBeDefined();
  if (!parsed) return;
  expect(parsed.class).toBe(wire.class);
  expect(parsed.code).toBe(wire.code);
  expect(parsed.correlationId).toMatch(/^corr-/);
  expect(parsed.extra).toBeUndefined();
  expect(serializeApiErrorObject(parsed)).toEqual(wire);
  // The same object nested under an error key, as an envelope would carry it.
  expect(serializeApiErrorObject(parseApiErrorObject({ error: wire }) ?? parsed)).toEqual(wire);
});

test('the operation outcome fixture carries its error object, which parses with retryable false', () => {
  const op = read('valid', 'operation-failed-with-error-code.json') as { outcome: { error: Record<string, unknown> } };
  const parsed = parseApiErrorObject(op.outcome.error);
  expect(parsed).toMatchObject({ class: 'invalid', code: 'input-rejected', correlationId: 'corr-01HZY1', retryable: false, retry: { retryable: false } });
  expect(parsed?.retryAfterSeconds).toBeUndefined();
  expect(serializeApiErrorObject(parsed as never)).toEqual(op.outcome.error);
});

test('every hint of the golden fixtures is read', () => {
  expect(parseApiErrorObject(read('valid', 'error-rate-limited.json'))).toMatchObject({ retryable: true, retry: { retryable: true, afterSeconds: 5 }, retryAfterSeconds: 5 });
  expect(parseApiErrorObject(read('valid', 'error-denied.json'))).toMatchObject({ requiredScopes: ['review:report:write'], requiredScope: 'review:report:write' });
  expect(parseApiErrorObject(read('valid', 'error-stale-version.json'))).toMatchObject({ currentVersion: '17' });
  expect(parseApiErrorObject(read('valid', 'error-invalid-fields.json'))?.fields).toEqual([{ pointer: '/limit', code: 'out-of-range' }]);
});

test('unknown extra fields survive a round trip, including ones that look like prototype keys', () => {
  const wire = JSON.parse(
    '{"class":"invalid","code":"validation-failed","message":"bad","correlationId":"corr-1","hint":{"docs":"x"},"futureList":[1,2],"__proto__":{"polluted":true}}',
  ) as Record<string, unknown>;
  const parsed = parseApiErrorObject(wire);
  expect(parsed?.extra).toEqual({ hint: { docs: 'x' }, futureList: [1, 2], ['__proto__']: { polluted: true } });
  expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  expect(Object.getPrototypeOf(parsed?.extra)).toBe(Object.prototype);
  const back = serializeApiErrorObject(parsed as never);
  expect(JSON.stringify(Object.entries(back).sort())).toBe(JSON.stringify(Object.entries(wire).sort()));
});

test('known fields of the wrong type are dropped, and the error is still an error', () => {
  const parsed = parseApiErrorObject({
    class: 'invalid',
    code: 'c',
    message: 'm',
    correlationId: 4,
    retry: { retryable: 'yes', afterSeconds: -1 },
    requiredScopes: [1, ''],
    fields: [{ pointer: 1 }, 'x'],
    currentVersion: 9,
  });
  expect(parsed).toEqual({ class: 'invalid', code: 'c', message: 'm' });
});

test('the 0.1.0 spellings still parse, and mirror the contract names', () => {
  expect(parseApiErrorObject({ class: 'denied', code: 'c', message: 'm', request_id: 'r1', required_scope: 'read', retry_after_seconds: 3 })).toEqual({
    class: 'denied',
    code: 'c',
    message: 'm',
    correlationId: 'r1',
    requestId: 'r1',
    requiredScope: 'read',
    requiredScopes: ['read'],
    retryAfterSeconds: 3,
  });
});

test('every invalid fixture is handled without throwing, and a missing correlation id is tolerated', () => {
  for (const name of names('invalid', '')) {
    const wire = read('invalid', name) as { outcome?: { error?: unknown } };
    expect(() => parseApiErrorObject(wire.outcome?.error ?? wire), name).not.toThrow();
  }
  const missing = parseApiErrorObject(read('invalid', 'error-missing-correlation-id.json'));
  expect(missing?.code).toBeDefined();
  expect(missing?.correlationId).toBeUndefined();
  expect(parseApiErrorObject(read('invalid', 'operation-outcome-error-missing-code.json'))).toBeUndefined();
});

test('ApiError carries the contract retry word and the normalized object', () => {
  const error = new ApiError(429, read('valid', 'error-rate-limited.json'));
  expect(error.retryable).toBe(true);
  expect(error.retryAfterMs).toBe(5000);
  expect(error.error?.correlationId).toBe('corr-01HZX7');
  expect(new ApiError(503, read('valid', 'error-canceled.json')).retryable).toBeUndefined();
});
