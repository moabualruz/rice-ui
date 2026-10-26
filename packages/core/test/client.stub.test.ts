// @vitest-environment node
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { parse } from 'yaml';

import { ApiError, createProductClient, parseApiErrorObject, parseRetryAfter, unwrap } from '../src/client';
import type { paths } from './fixtures/items.paths';
import { STUB_ROUTE_INVENTORY, type StubServer, startStub, VALID_TOKEN } from './stub-server';

let stub: StubServer;
beforeAll(async () => {
  stub = await startStub();
});
afterAll(() => stub.stop());
beforeEach(() => {
  stub.reset();
});

const client = (options: Parameters<typeof createProductClient>[0] = {}) => createProductClient<paths>({ baseUrl: stub.url, ...options });
const routeManifest = JSON.parse(readFileSync(new URL('./fixtures/api-standard.routes.json', import.meta.url), 'utf8')) as {
  routes: { method: string; path: string; transport: string }[];
};
type ContractResponse = { $ref?: string; content?: Record<string, { schema?: { $ref?: string } }> };
type ContractSpec = {
  paths: Record<string, Record<string, { responses: Record<string, ContractResponse> }>>;
  components: { responses: Record<string, ContractResponse>; schemas: Record<string, unknown> };
};
const contract = parse(readFileSync(new URL('./fixtures/items.openapi.yaml', import.meta.url), 'utf8')) as ContractSpec;
const schemaValidator = new Ajv2020({ allErrors: true, strict: false });
const problemTypes = new Map([
  ['invalid-argument', 'https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/invalid-argument.md'],
  ['invalid-page-token', 'https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/invalid-page-token.md'],
  ['unauthenticated', 'https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/unauthenticated.md'],
  ['permission-denied', 'https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/permission-denied.md'],
  ['not-found', 'https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/not-found.md'],
  ['conflict', 'https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/conflict.md'],
  ['rate-limited', 'https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/rate-limited.md'],
  ['internal', 'https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/internal.md'],
  ['unavailable', 'https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/unavailable.md'],
]);

function expectOpenApiBody(body: unknown, status: number, path: string, method: string): void {
  const responses = contract.paths[path]?.[method]?.responses;
  let responseSpec = responses?.[String(status)] ?? responses?.default;
  while (responseSpec?.$ref) {
    const name = responseSpec.$ref.split('/').at(-1);
    if (!name) throw new Error(`OpenAPI response reference is invalid: ${responseSpec.$ref}`);
    responseSpec = contract.components.responses[name];
  }
  const schema = responseSpec?.content?.['application/json']?.schema ?? responseSpec?.content?.['application/problem+json']?.schema;
  expect(schema?.$ref).toBeDefined();
  if (!schema?.$ref) throw new Error(`OpenAPI response schema is missing for ${method.toUpperCase()} ${path} (${status})`);
  const validate = schemaValidator.compile({
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    components: contract.components,
    $ref: schema.$ref,
  });
  expect(validate(body), JSON.stringify(validate.errors)).toBe(true);
}

test('the executable stub accepts exactly the profile-inventoried route methods and transports', () => {
  expect(STUB_ROUTE_INVENTORY).toEqual(routeManifest.routes.map(({ method, path, transport }) => ({ method, path, transport })));
});

test('stub JSON response bodies conform to the authoritative OpenAPI response schemas', async () => {
  const list = await client().GET('/api/v1/items');
  expectOpenApiBody(list.data, list.response.status, '/api/v1/items', 'get');

  const created = await client().POST('/api/v1/items', { body: { name: 'beta' } });
  expectOpenApiBody(created.data, created.response.status, '/api/v1/items', 'post');
  expect(created.response.headers.get('cache-control')).toBe('no-store');

  const replaced = await client().PUT('/api/v1/items/{id}', { params: { path: { id: 'a' } }, body: { name: 'renamed', version: 3 } });
  expectOpenApiBody(replaced.data, replaced.response.status, '/api/v1/items/{id}', 'put');
  expect(replaced.response.headers.get('cache-control')).toBe('no-store');

  const slow = await client().GET('/api/v1/probes/slow', { params: { query: { ms: 0 } } });
  expectOpenApiBody(slow.data, slow.response.status, '/api/v1/probes/slow', 'get');
  const successfulStatus = await client().GET('/api/v1/statuses/{code}', { params: { path: { code: 200 } } });
  expectOpenApiBody(successfulStatus.data, successfulStatus.response.status, '/api/v1/statuses/{code}', 'get');

  const sessionClient = client({ getToken: () => VALID_TOKEN });
  const session = await sessionClient.GET('/api/v1/sessions/current');
  expectOpenApiBody(session.data, session.response.status, '/api/v1/sessions/current', 'get');
  const sessionPost = await sessionClient.POST('/api/v1/sessions/current', { body: { name: 'payload' } });
  expectOpenApiBody(sessionPost.data, sessionPost.response.status, '/api/v1/sessions/current', 'post');

  const echo = await client().GET('/api/v1/probes/echo');
  expectOpenApiBody(echo.data, echo.response.status, '/api/v1/probes/echo', 'get');
  const report = await client().POST('/api/v1/probes/echo', { body: { probe: 'test', ok: true, origin: 'http://localhost', steps: [] } });
  expectOpenApiBody(report.data, report.response.status, '/api/v1/probes/echo', 'post');

  const invalid = await client().GET('/api/v1/items', { params: { query: { page_size: -1 } } });
  expectOpenApiBody(invalid.error, invalid.response.status, '/api/v1/items', 'get');
  const unauthenticated = await client().GET('/api/v1/sessions/current');
  expectOpenApiBody(unauthenticated.error, unauthenticated.response.status, '/api/v1/sessions/current', 'get');
  const unauthenticatedPost = await client().POST('/api/v1/sessions/current', { body: { name: 'payload' } });
  expectOpenApiBody(unauthenticatedPost.error, unauthenticatedPost.response.status, '/api/v1/sessions/current', 'post');
});

test('every declared list problem response conforms to its OpenAPI schema', async () => {
  for (const status of [400, 401, 403, 404, 408, 429, 500, 503]) {
    stub.failNext('/api/v1/items', status);
    const response = await fetch(`${stub.url}/api/v1/items`);
    expect(response.status).toBe(status);
    const problem = (await response.json()) as { type: string; code: string };
    expectOpenApiBody(problem, response.status, '/api/v1/items', 'get');
    expect(problem.type).toBe(problemTypes.get(problem.code));
  }
});

test('503 problem responses send Retry-After and the client parses its delay', async () => {
  stub.retryAfterSeconds = 7;
  stub.failNext('/api/v1/items', 503);
  const response = await client().GET('/api/v1/items');
  expect(response.response.headers.get('Retry-After')).toBe('7');

  let error: unknown;
  try {
    unwrap(response);
  } catch (caught) {
    error = caught;
  }
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 503, retryAfterMs: 7_000 });
});

test('the event route authentication problem conforms to its OpenAPI schema', async () => {
  stub.sseRequireToken = true;
  const response = await fetch(`${stub.url}/api/v1/events`, { headers: { authorization: 'Bearer bad' } });
  expect(response.status).toBe(401);
  expectOpenApiBody(await response.json(), response.status, '/api/v1/events', 'get');
});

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
  expect(second.data?.items[0]?.id).not.toBe(first.data?.items.at(-1)?.id);
  expect(stub.last().query.get('page_token')).toBe(first.data?.next_page_token);

  const capped = await client().GET('/api/v1/items', { params: { query: { page_size: 900 } } });
  expect(capped.data?.items).toHaveLength(200);
  expect(capped.data?.next_page_token).toBeTruthy();

  const zero = await client().GET('/api/v1/items', { params: { query: { page_size: 0 } } });
  expect(zero.data?.items).toHaveLength(50);
});

test('a continuation Link preserves its query and matches the page token', async () => {
  stub.seedItems(3);
  const requestUrl = new URL(`${stub.url}/api/v1/items`);
  requestUrl.searchParams.set('page_size', '1');
  requestUrl.searchParams.set('filter', 'name != "item 2"');
  requestUrl.searchParams.set('order_by', 'name desc');
  const first = await fetch(requestUrl);
  const page = (await first.json()) as { items: { id: string; name: string }[]; next_page_token: string };
  expect(page.next_page_token).toBeTruthy();

  const link = first.headers.get('link');
  const match = /^<([^>]+)>; rel="next"$/.exec(link ?? '');
  expect(match).not.toBeNull();
  if (!match) throw new Error('a nonterminal page must include a next link');
  const nextUrl = new URL(match[1]);
  expect(nextUrl.origin).toBe(new URL(stub.url).origin);
  expect(nextUrl.pathname).toBe('/api/v1/items');
  expect(nextUrl.searchParams.get('page_size')).toBe('1');
  expect(nextUrl.searchParams.get('filter')).toBe('name != "item 2"');
  expect(nextUrl.searchParams.get('order_by')).toBe('name desc');
  expect(nextUrl.searchParams.get('page_token')).toBe(page.next_page_token);
  expect(first.headers.get('access-control-expose-headers')).toContain('link');

  const second = await fetch(nextUrl);
  expect(((await second.json()) as { items: { name: string }[] }).items).toEqual([{ id: 'item-0', name: 'item 0', version: 1 }]);
  const terminal = await fetch(`${stub.url}/api/v1/items?page_size=5`);
  expect(terminal.headers.get('link')).toBeNull();
});

test('the list route revalidates unchanged pages and changes validators after item mutations', async () => {
  stub.seedItems(3);
  const pagedUrl = `${stub.url}/api/v1/items?page_size=1`;
  const page = await fetch(pagedUrl);
  const pageEtag = page.headers.get('etag');
  expect(pageEtag).toMatch(/^"[a-f0-9]{64}"$/);
  const repeatedPage = await fetch(pagedUrl);
  expect(repeatedPage.headers.get('etag')).toBe(pageEtag);
  const unchangedPage = await fetch(pagedUrl, { headers: { 'if-none-match': pageEtag ?? '' } });
  expect(unchangedPage.status).toBe(304);
  expect(unchangedPage.headers.get('etag')).toBe(pageEtag);
  expect(await unchangedPage.text()).toBe('');

  const collectionUrl = `${stub.url}/api/v1/items`;
  const beforeCreate = await fetch(collectionUrl);
  const beforeCreateEtag = beforeCreate.headers.get('etag');
  const create = await fetch(collectionUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'new item' }),
  });
  expect(create.status).toBe(201);
  const afterCreate = await fetch(collectionUrl, { headers: { 'if-none-match': beforeCreateEtag ?? '' } });
  expect(afterCreate.status).toBe(200);
  expect(afterCreate.headers.get('etag')).not.toBe(beforeCreateEtag);
  expect((await afterCreate.json()).items).toHaveLength(4);

  const beforeUpdateEtag = afterCreate.headers.get('etag');
  const update = await fetch(`${stub.url}/api/v1/items/item-0`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'renamed item', version: 1 }),
  });
  expect(update.status).toBe(200);
  const afterUpdate = await fetch(collectionUrl, { headers: { 'if-none-match': beforeUpdateEtag ?? '' } });
  expect(afterUpdate.status).toBe(200);
  expect(afterUpdate.headers.get('etag')).not.toBe(beforeUpdateEtag);
  expect((await afterUpdate.json()).items).toContainEqual(expect.objectContaining({ id: 'item-0', name: 'renamed item', version: 2 }));

  const latestEtag = afterUpdate.headers.get('etag');
  const unchangedCollection = await fetch(collectionUrl, { headers: { 'if-none-match': latestEtag ?? '' } });
  expect(unchangedCollection.status).toBe(304);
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
  const { data, response } = await client({ getToken: () => token, onUnauthorized }).GET('/api/v1/sessions/current');
  expect(response.status).toBe(200);
  expect(data).toEqual({ subject: 'tester' });
  expect(onUnauthorized).toHaveBeenCalledOnce();
  expect(stub.requests.map((r) => r.headers.authorization)).toEqual(['Bearer expired', `Bearer ${VALID_TOKEN}`]);
});

test('a second 401 is returned, with no loop; onUnauthorized resolving false gives up without a retry', async () => {
  const onUnauthorized = vi.fn(async () => undefined);
  const stillBad = await client({ getToken: () => 'bad', onUnauthorized }).GET('/api/v1/sessions/current');
  expect(stillBad.response.status).toBe(401);
  expect(stillBad.error).toMatchObject({ status: 401, code: 'unauthenticated', correlation_id: expect.stringMatching(/^req-/) });
  expect(onUnauthorized).toHaveBeenCalledOnce();
  expect(stub.count('/api/v1/sessions/current')).toBe(2);

  stub.requests.length = 0;
  const giveUp = vi.fn(async () => false);
  const refused = await client({ getToken: () => 'bad', onUnauthorized: giveUp }).GET('/api/v1/sessions/current');
  expect(refused.response.status).toBe(401);
  expect(stub.count('/api/v1/sessions/current')).toBe(1);
});

test('a write is replayed with its body after a 401 refresh', async () => {
  let token = 'expired';
  const onUnauthorized = async () => {
    token = VALID_TOKEN;
  };
  const { data, response } = await client({ getToken: () => token, onUnauthorized }).POST('/api/v1/sessions/current', { body: { name: 'gamma' } });
  expect(response.status).toBe(200);
  expect(JSON.parse(data?.body ?? '{}')).toEqual({ name: 'gamma' });
  expect(stub.requests.map((r) => r.method)).toEqual(['POST', 'POST']);
  expect(JSON.parse(stub.requests[0].body)).toEqual({ name: 'gamma' });
});

test('with no 401 handler a 401 is just returned', async () => {
  const { response } = await client({ getToken: () => 'bad' }).GET('/api/v1/sessions/current');
  expect(response.status).toBe(401);
  expect(stub.count('/api/v1/sessions/current')).toBe(1);
});

test('204 has no data and unwrap returns undefined', async () => {
  const result = await client().GET('/api/v1/probes/empty');
  expect(result.response.status).toBe(204);
  expect(result.data).toBeUndefined();
  expect(unwrap(result)).toBeUndefined();
});

test.each([
  [401, 'unauthenticated'],
  [403, 'permission-denied'],
  [404, 'not-found'],
  [429, 'rate-limited'],
  [500, 'internal'],
])('status %i is an ApiError carrying an RFC 9457 problem', async (status, code) => {
  const result = await client().GET('/api/v1/statuses/{code}', { params: { path: { code: status } } });
  expectOpenApiBody(result.error, result.response.status, '/api/v1/statuses/{code}', 'get');
  const apiError = capture(() => unwrap(result));
  expect(apiError).toBeInstanceOf(ApiError);
  if (!apiError) return;
  expect(apiError.status).toBe(status);
  expect(apiError.problem).toMatchObject({ status, code, correlationId: expect.stringMatching(/^req-/) });
  expect(apiError.message).toBe(apiError.problem?.detail);
  expect(apiError.body).toMatchObject({ status, code });
  expect(result.response.headers.get('content-type')).toBe('application/problem+json');
  expect(result.response.headers.get('cache-control')).toBe('no-store');
});

test('404, 409 and 400 item failures use the declared problem response', async () => {
  const missing = await client().PUT('/api/v1/items/{id}', { params: { path: { id: 'missing' } }, body: { name: 'x', version: 1 } });
  expect(missing.response.status).toBe(404);
  expectOpenApiBody(missing.error, missing.response.status, '/api/v1/items/{id}', 'put');

  const stale = await client().PUT('/api/v1/items/{id}', { params: { path: { id: 'a' } }, body: { name: 'x', version: 1 } });
  expect(stale.response.status).toBe(409);
  expectOpenApiBody(stale.error, stale.response.status, '/api/v1/items/{id}', 'put');
  expect(stale.error).toMatchObject({ code: 'conflict', current_version: '3' });
  expect(() => unwrap(stale)).toThrow('The item changed since it was read.');
  expect(stale.response.headers.get('content-type')).toBe('application/problem+json');

  const ok = await client().PUT('/api/v1/items/{id}', { params: { path: { id: 'a' } }, body: { name: 'alpha2', version: 3 } });
  expect(unwrap(ok)).toMatchObject({ name: 'alpha2', version: 4 });

  const invalid = await client().POST('/api/v1/items', { body: { name: '' } });
  expect(invalid.response.status).toBe(400);
  expectOpenApiBody(invalid.error, invalid.response.status, '/api/v1/items', 'post');
  expect(invalid.error).toMatchObject({ code: 'invalid-argument', status: 400 });

  const invalidUpdate = await client().PUT('/api/v1/items/{id}', { params: { path: { id: 'a' } }, body: { name: '', version: 3 } });
  expect(invalidUpdate.response.status).toBe(400);
  expectOpenApiBody(invalidUpdate.error, invalidUpdate.response.status, '/api/v1/items/{id}', 'put');
  expect(invalidUpdate.error).toMatchObject({ code: 'invalid-argument', status: 400 });
});

test('429 carries Retry-After into the ApiError', async () => {
  const limited = await client().GET('/api/v1/statuses/{code}', { params: { path: { code: 429 } } });
  expect(capture(() => unwrap(limited))).toMatchObject({ status: 429, retryAfterMs: 2000 });
  expect(limited.response.headers.get('retry-after')).toBe('2');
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
  const result = await client({ fetch: async () => new Response('<html><body>Bad gateway</body></html>', { status: 502, headers: { 'content-type': 'text/html' } }) }).GET(
    '/api/v1/items',
  );
  const error = capture(() => unwrap(result));
  expect(error?.status).toBe(502);
  expect(error?.body).toBe('<html><body>Bad gateway</body></html>');
  expect(error?.error).toBeUndefined();
  expect(error?.message).toBe('request failed: 502');
});

test('abort through an AbortSignal and the timeout option both cancel a slow request', async () => {
  const controller = new AbortController();
  const aborted = client().GET('/api/v1/probes/slow', { params: { query: { ms: 5000 } }, signal: controller.signal });
  setTimeout(() => controller.abort(), 30);
  await expect(aborted).rejects.toMatchObject({ name: 'AbortError' });

  const started = Date.now();
  const slow = client({ timeoutMs: 50 });
  await expect(slow.GET('/api/v1/probes/slow', { params: { query: { ms: 5000 } } })).rejects.toMatchObject({ name: 'TimeoutError' });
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
  }).GET('/api/v1/probes/echo');
  expect(seen).toEqual([`${stub.url}/api/v1/probes/echo`]);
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

test('the list route parses quoted AIP filter strings, comparisons, uppercase AND and timestamps', async () => {
  stub.seedItems(5);
  const filtered = await client().GET('/api/v1/items', {
    params: { query: { filter: 'name = "item 2" AND version >= 1', order_by: 'name desc', page_size: 1 } },
  });
  expect(filtered.data?.items.map((item) => item.id)).toEqual(['item-2']);

  const numericRange = await client().GET('/api/v1/items', { params: { query: { filter: 'version > 0 AND version <= 1' } } });
  expect(numericRange.data?.items).toHaveLength(5);
  const timestampRange = await client().GET('/api/v1/items', {
    params: { query: { filter: 'createdAt >= "2025-01-01T00:00:02Z" AND createdAt < "2025-01-01T00:00:04Z"' } },
  });
  expect(timestampRange.data?.items.map((item) => item.id)).toEqual(['item-2', 'item-3']);
  const timestampOrder = await client().GET('/api/v1/items', { params: { query: { order_by: 'createdAt desc', page_size: 1 } } });
  expect(timestampOrder.data?.items[0]?.id).toBe('item-4');

  const quotedEscape = await fetch(`${stub.url}/api/v1/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'quoted "name"' }),
  });
  expect(quotedEscape.status).toBe(201);
  const escapedFilter = await client().GET('/api/v1/items', { params: { query: { filter: 'name = "quoted \\"name\\""' } } });
  expect(escapedFilter.data?.items.map((item) => item.name)).toEqual(['quoted "name"']);

  for (const filter of [
    'unknown = 1',
    'name = item',
    "name = 'item 1'",
    'name > "item 1"',
    'id <= "item-1"',
    'version = "1"',
    'version > 0 and version < 2',
    'createdAt >= yesterday',
    'name =',
    `name = "${'é'.repeat(2045)}"`,
  ]) {
    const invalid = await client().GET('/api/v1/items', { params: { query: { filter } } });
    expect(invalid.response.status).toBe(400);
    expect(invalid.error).toMatchObject({ status: 400, code: 'invalid-argument' });
  }
});

test('order defaults ascending, omits asc, and appends id as a stable unique tie-breaker', async () => {
  stub.seedItems(3);
  const defaultOrder = await client().GET('/api/v1/items');
  expect(defaultOrder.data?.items.map((item) => item.id)).toEqual(['item-0', 'item-1', 'item-2']);

  const created = await fetch(`${stub.url}/api/v1/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: '0' }),
  });
  expect(created.status).toBe(201);
  const nameOrder = await client().GET('/api/v1/items', { params: { query: { order_by: 'name' } } });
  expect(nameOrder.data?.items.map((item) => item.id)).toEqual(['n3', 'item-0', 'item-1', 'item-2']);
  const firstByFilter = await client().GET('/api/v1/items', { params: { query: { page_size: 1, filter: 'version >= 1', order_by: 'name' } } });
  const secondByNormalizedQuery = await client().GET('/api/v1/items', {
    params: { query: { page_size: 1, filter: 'version>=1', order_by: 'name asc', page_token: firstByFilter.data?.next_page_token ?? '' } },
  });
  expect(secondByNormalizedQuery.response.status).toBe(200);

  stub.seedItems(12);
  const tied = await client().GET('/api/v1/items', { params: { query: { order_by: 'version desc', page_size: 5 } } });
  expect(tied.data?.items.map((item) => item.id)).toEqual(['item-0', 'item-1', 'item-10', 'item-11', 'item-2']);
});

test('invalid query syntax returns invalid-argument and malformed page tokens return invalid-page-token', async () => {
  for (const query of [{ order_by: 'name sideways' }, { order_by: 'id asc, id desc' }, { order_by: 'id, name, version, createdAt' }, { page_size: -1 }]) {
    const invalid = await client().GET('/api/v1/items', { params: { query } });
    expect(invalid.response.status).toBe(400);
    expect(invalid.response.headers.get('content-type')).toBe('application/problem+json');
    expect(invalid.response.headers.get('cache-control')).toBe('no-store');
    expect(invalid.error).toMatchObject({ status: 400, code: 'invalid-argument', correlation_id: expect.stringMatching(/^req-/) });
  }
  const invalid = await client().GET('/api/v1/items', { params: { query: { page_token: 'unknown' } } });
  expect(invalid.response.status).toBe(400);
  expect(invalid.error).toMatchObject({ status: 400, code: 'invalid-page-token' });
});

test('page tokens reject tampering, expiry, collection mutations, principal changes and auth-epoch changes', async () => {
  const url = `${stub.url}/api/v1/items?page_size=1`;
  const issue = async (headers?: HeadersInit): Promise<string> => {
    const response = await fetch(url, { headers });
    expect(response.status).toBe(200);
    const page = (await response.json()) as { next_page_token: string };
    expect(page.next_page_token).toMatch(/^p1\.[A-Za-z0-9_-]{43}$/);
    return page.next_page_token;
  };
  const expectInvalidPageToken = async (token: string, headers?: HeadersInit, query = ''): Promise<void> => {
    const response = await fetch(`${url}${query}&page_token=${encodeURIComponent(token)}`, { headers });
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({
      code: 'invalid-page-token',
      type: 'https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/invalid-page-token.md',
    });
  };

  stub.seedItems(3);
  const valid = await issue();
  await expectInvalidPageToken(valid, undefined, '&order_by=name');
  const last = valid.at(-1) === 'A' ? 'B' : 'A';
  await expectInvalidPageToken(`${valid.slice(0, -1)}${last}`);

  stub.reset();
  stub.seedItems(3);
  stub.pageTokenTtlMs = 1;
  const expired = await issue();
  await new Promise((resolve) => setTimeout(resolve, 10));
  await expectInvalidPageToken(expired);

  stub.reset();
  stub.seedItems(3);
  const mutated = await issue();
  const created = await fetch(`${stub.url}/api/v1/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'changed collection' }),
  });
  expect(created.status).toBe(201);
  await expectInvalidPageToken(mutated);

  stub.reset();
  stub.seedItems(3);
  const authHeaders = { authorization: 'Bearer principal-one' };
  const principalBound = await issue(authHeaders);
  await expectInvalidPageToken(principalBound, { authorization: 'Bearer principal-two' });

  stub.reset();
  stub.seedItems(3);
  const epochBound = await issue({ authorization: 'Bearer principal' });
  stub.validToken = 'rotated-valid-token';
  await expectInvalidPageToken(epochBound, { authorization: 'Bearer principal' });
});

test('the list route rejects unsupported offset and all parameters and writes reject invalid names', async () => {
  for (const parameter of ['offset=1', 'all=true']) {
    const invalidList = await fetch(`${stub.url}/api/v1/items?${parameter}`);
    expect(invalidList.status).toBe(400);
    expectOpenApiBody(await invalidList.json(), invalidList.status, '/api/v1/items', 'get');
  }

  const numericName = await fetch(`${stub.url}/api/v1/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 123 }),
  });
  expect(numericName.status).toBe(400);
  expectOpenApiBody(await numericName.json(), numericName.status, '/api/v1/items', 'post');

  const missingName = await fetch(`${stub.url}/api/v1/items/a`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: 3 }),
  });
  expect(missingName.status).toBe(400);
  expectOpenApiBody(await missingName.json(), missingName.status, '/api/v1/items/{id}', 'put');
});
