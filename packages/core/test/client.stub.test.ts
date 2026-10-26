// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { ApiError, createProductClient, parseApiErrorObject, parseRetryAfter, unwrap } from '../src/client';
import type { paths } from './fixtures/items.paths';
import { type StubServer, startStub, VALID_TOKEN } from './stub-server';

let stub: StubServer;
beforeAll(async () => {
  stub = await startStub();
});
afterAll(() => stub.stop());
beforeEach(() => {
  stub.reset();
});

const client = (options: Parameters<typeof createProductClient>[0] = {}) => createProductClient<paths>({ baseUrl: stub.url, ...options });

test('without a base URL in Node the client needs an absolute URL, with one it reaches the stub', async () => {
  const { data, response } = await client().GET('/api/v1/items');
  expect(response.status).toBe(200);
  expect(data?.items[0]).toEqual({ id: 'a', name: 'alpha', version: 3 });
  expect(stub.last().headers['cache-control']).toBe('no-cache');
});

test('a query parameter and a JSON write travel to the server', async () => {
  const list = await client().GET('/api/v1/items', { params: { query: { page_size: 1 } } });
  expect(list.data?.items).toHaveLength(1);
  expect(stub.last().query.get('page_size')).toBe('1');
  const created = await client().POST('/api/v1/items', { body: { name: 'beta' } });
  expect(created.response.status).toBe(201);
  expect(created.data).toMatchObject({ name: 'beta', version: 1 });
  expect(JSON.parse(stub.last().body)).toEqual({ name: 'beta' });
});

test('the local list route uses bounded cursor pages with opaque continuation tokens', async () => {
  stub.seedItems(205);
  const first = await client().GET('/api/v1/items');
  expect(first.data?.items).toHaveLength(50);
  expect(first.data?.next_page_token).toBeTruthy();
  expect(first.response.headers.get('cache-control')).toBe('private, no-cache, must-revalidate');
  expect(stub.last().query.get('page_size')).toBeNull();

  const second = await client().GET('/api/v1/items', { params: { query: { page_token: first.data?.next_page_token ?? '' } } });
  expect(second.data?.items[0]?.id).toBe('item-50');
  expect(stub.last().query.get('page_token')).toBe(first.data?.next_page_token);

  const capped = await client().GET('/api/v1/items', { params: { query: { page_size: 900 } } });
  expect(capped.data?.items).toHaveLength(200);
  expect(capped.data?.next_page_token).toBeTruthy();

  const zero = await client().GET('/api/v1/items', { params: { query: { page_size: 0 } } });
  expect(zero.data?.items).toHaveLength(50);
});

test('Bearer from a synchronous and from an asynchronous getToken; none when the token is empty', async () => {
  await client({ getToken: () => 'sync-token' }).GET('/api/v1/items');
  expect(stub.last().headers.authorization).toBe('Bearer sync-token');
  await client({ getToken: async () => 'async-token' }).GET('/api/v1/items');
  expect(stub.last().headers.authorization).toBe('Bearer async-token');
  for (const empty of [null, undefined, '']) {
    await client({ getToken: () => empty }).GET('/api/v1/items');
    expect(stub.last().headers.authorization).toBeUndefined();
  }
});

test('a 401 refreshes through onUnauthorized and retries exactly once with the new token', async () => {
  let token = 'expired';
  const onUnauthorized = vi.fn(async () => {
    token = VALID_TOKEN;
  });
  const { data, response } = await client({ getToken: () => token, onUnauthorized }).GET('/api/v1/secure');
  expect(response.status).toBe(200);
  expect(data).toEqual({ subject: 'tester' });
  expect(onUnauthorized).toHaveBeenCalledOnce();
  expect(stub.requests.map((r) => r.headers.authorization)).toEqual(['Bearer expired', `Bearer ${VALID_TOKEN}`]);
});

test('a second 401 is returned, with no loop; onUnauthorized resolving false gives up without a retry', async () => {
  const onUnauthorized = vi.fn(async () => undefined);
  const stillBad = await client({ getToken: () => 'bad', onUnauthorized }).GET('/api/v1/secure');
  expect(stillBad.response.status).toBe(401);
  expect(stillBad.error).toMatchObject({ class: 'denied', code: 'auth.unauthenticated' });
  expect(onUnauthorized).toHaveBeenCalledOnce();
  expect(stub.count('/api/v1/secure')).toBe(2);

  stub.requests.length = 0;
  const giveUp = vi.fn(async () => false);
  const refused = await client({ getToken: () => 'bad', onUnauthorized: giveUp }).GET('/api/v1/secure');
  expect(refused.response.status).toBe(401);
  expect(stub.count('/api/v1/secure')).toBe(1);
});

test('a write is replayed with its body after a 401 refresh', async () => {
  let token = 'expired';
  const onUnauthorized = async () => {
    token = VALID_TOKEN;
  };
  const { data, response } = await client({ getToken: () => token, onUnauthorized }).POST('/api/v1/secure', { body: { name: 'gamma' } });
  expect(response.status).toBe(200);
  expect(JSON.parse(data?.body ?? '{}')).toEqual({ name: 'gamma' });
  expect(stub.requests.map((r) => r.method)).toEqual(['POST', 'POST']);
  expect(JSON.parse(stub.requests[0].body)).toEqual({ name: 'gamma' });
});

test('with no 401 handler a 401 is just returned', async () => {
  const { response } = await client({ getToken: () => 'bad' }).GET('/api/v1/secure');
  expect(response.status).toBe(401);
  expect(stub.count('/api/v1/secure')).toBe(1);
});

test('204 has no data and unwrap returns undefined', async () => {
  const result = await client().GET('/api/v1/empty');
  expect(result.response.status).toBe(204);
  expect(result.data).toBeUndefined();
  expect(unwrap(result)).toBeUndefined();
});

test.each([
  [401, 'denied', 'auth.unauthenticated'],
  [403, 'denied', 'auth.forbidden'],
  [404, 'not-found', 'resource.not_found'],
  [429, 'rate-limited', 'rate.limited'],
  [500, 'unavailable-backend', 'backend.failed'],
])('status %i is an ApiError carrying the status, the raw body and the normalized error object', async (status, errorClass, code) => {
  const result = await client().GET('/api/v1/status/{code}', { params: { path: { code: status } } });
  const apiError = capture(() => unwrap(result));
  expect(apiError).toBeInstanceOf(ApiError);
  if (!apiError) return;
  expect(apiError.status).toBe(status);
  expect(apiError.error).toMatchObject({ class: errorClass, code });
  expect(apiError.error?.requestId).toMatch(/^req-/);
  expect(apiError.message).toBe(apiError.error?.message);
  expect(apiError.body).toMatchObject({ class: errorClass, code });
});

test('409 stale version and 422 invalid carry their classes', async () => {
  const stale = await client().PUT('/api/v1/items/{id}', { params: { path: { id: 'a' } }, body: { name: 'x', version: 1 } });
  expect(stale.response.status).toBe(409);
  expect(stale.error).toMatchObject({ class: 'stale-version', code: 'version.stale' });
  expect(() => unwrap(stale)).toThrow('the item changed since it was read');

  const ok = await client().PUT('/api/v1/items/{id}', { params: { path: { id: 'a' } }, body: { name: 'alpha2', version: 3 } });
  expect(unwrap(ok)).toMatchObject({ name: 'alpha2', version: 4 });

  const invalid = await client().POST('/api/v1/items', { body: { name: '' } });
  expect(invalid.response.status).toBe(422);
  expect(invalid.error?.class).toBe('invalid');
});

test('429 carries Retry-After into the ApiError; without the header there is no hint', async () => {
  const limited = await client().GET('/api/v1/status/{code}', { params: { path: { code: 429 } } });
  expect(capture(() => unwrap(limited))).toMatchObject({ status: 429, retryAfterMs: 2000 });

  stub.retryAfterSeconds = undefined;
  const bare = await client().GET('/api/v1/status/{code}', { params: { path: { code: 429 } } });
  expect(capture(() => unwrap(bare))).toMatchObject({ status: 429 });
  expect(capture(() => unwrap(bare))?.retryAfterMs).toBeUndefined();
});

function capture(run: () => unknown): ApiError | undefined {
  try {
    run();
  } catch (error) {
    return error as ApiError;
  }
  return undefined;
}

test('a non-JSON error body is kept as text and is not an api/v1 error object', async () => {
  const result = await client().GET('/api/v1/html-error');
  const error = capture(() => unwrap(result));
  expect(error?.status).toBe(502);
  expect(error?.body).toBe('<html><body>Bad gateway</body></html>');
  expect(error?.error).toBeUndefined();
  expect(error?.message).toBe('request failed: 502');
});

test('abort through an AbortSignal and the timeout option both cancel a slow request', async () => {
  const controller = new AbortController();
  const aborted = client().GET('/api/v1/slow', { params: { query: { ms: 5000 } }, signal: controller.signal });
  setTimeout(() => controller.abort(), 30);
  await expect(aborted).rejects.toMatchObject({ name: 'AbortError' });

  const started = Date.now();
  const slow = client({ timeoutMs: 50 });
  await expect(slow.GET('/api/v1/slow', { params: { query: { ms: 5000 } } })).rejects.toMatchObject({ name: 'TimeoutError' });
  expect(Date.now() - started).toBeLessThan(2000);

  const fast = await client({ timeoutMs: 2000 }).GET('/api/v1/items');
  expect(fast.response.status).toBe(200);
});

test('a custom fetch is used, and the cookie and Authorization echo shows what the client sends', async () => {
  const seen: string[] = [];
  const { data: echo } = await client({
    getToken: () => 'echo-token',
    fetch: (request, init) => {
      seen.push(request.url);
      return fetch(new Request(request, { headers: new Headers([...request.headers, ['cookie', 'sid=1']]) }), init);
    },
  }).GET('/api/v1/echo');
  expect(seen).toEqual([`${stub.url}/api/v1/echo`]);
  expect(echo).toMatchObject({ authorization: 'Bearer echo-token', cookie: 'sid=1' });
});

test('a CORS preflight is answered for a webview origin with the headers the client sends', async () => {
  const response = await fetch(`${stub.url}/api/v1/items`, {
    method: 'OPTIONS',
    headers: { Origin: 'tauri://localhost', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization, content-type' },
  });
  expect(response.status).toBe(204);
  expect(response.headers.get('access-control-allow-origin')).toBe('tauri://localhost');
  expect(response.headers.get('access-control-allow-headers')).toContain('authorization');
  expect(response.headers.get('access-control-allow-headers')).toContain('last-event-id');
});

test('parseApiErrorObject accepts the object itself or one under error, and rejects anything else', () => {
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
  expect(parseApiErrorObject({ error: { class: 'invalid', code: 'c', message: 'm', requestId: 'r2' } })?.requestId).toBe('r2');
  expect(parseApiErrorObject({ class: 'invalid', code: 'c', message: 'm', retryAfterSeconds: -1 })).toEqual({ class: 'invalid', code: 'c', message: 'm' });
  for (const bad of [null, undefined, 'text', 4, {}, { class: 'x', code: 'y' }, { error: 'nope' }]) expect(parseApiErrorObject(bad)).toBeUndefined();
});

test('parseRetryAfter reads delta seconds and HTTP dates and ignores garbage', () => {
  expect(parseRetryAfter('3')).toBe(3000);
  expect(parseRetryAfter(' 0 ')).toBe(0);
  const now = Date.parse('2026-10-12T10:00:00Z');
  expect(parseRetryAfter('Mon, 12 Oct 2026 10:00:05 GMT', now)).toBe(5000);
  expect(parseRetryAfter('Mon, 12 Oct 2026 09:00:00 GMT', now)).toBe(0);
  expect(parseRetryAfter('soon')).toBeUndefined();
  expect(parseRetryAfter(null)).toBeUndefined();
  expect(parseRetryAfter('')).toBeUndefined();
});

test('a contract shaped failure from the server reaches ApiError with its correlation id and retry word', async () => {
  stub.contractErrors = true;
  const limited = await client().GET('/api/v1/status/{code}', { params: { path: { code: 429 } } });
  const error = capture(() => unwrap(limited));
  expect(error?.error).toMatchObject({ class: 'rate-limited', code: 'rate.limited', retry: { retryable: true, afterSeconds: 2 } });
  expect(error?.error?.correlationId).toMatch(/^req-/);
  expect(error?.retryable).toBe(true);
  const missing = await client().GET('/api/v1/status/{code}', { params: { path: { code: 404 } } });
  expect(capture(() => unwrap(missing))).toMatchObject({ retryable: false, error: { class: 'not-found' } });
});
