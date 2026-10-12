import { afterEach, expect, test, vi } from 'vitest';

import { ApiError, createProductClient, unwrap } from './client';

type NoParams = { query?: never; header?: never; path?: never; cookie?: never };
// The shape openapi-typescript generates for a product: one path with a read and a write.
interface Paths {
  '/api/items': {
    parameters: NoParams;
    get: {
      parameters: NoParams;
      requestBody?: never;
      responses: { 200: { headers: { [name: string]: unknown }; content: { 'application/json': { items: string[] } } } };
    };
    post: {
      parameters: NoParams;
      requestBody: { content: { 'application/json': { name: string } } };
      responses: { 204: { headers: { [name: string]: unknown }; content?: never } };
    };
  };
}

afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('the client defaults to the page origin and the current global fetch, and never caches a read', async () => {
  const fetchStub = vi.fn(async (_request: Request, _init?: RequestInit) => json({ items: ['a'] }));
  vi.stubGlobal('fetch', fetchStub);

  const { data, response } = await createProductClient<Paths>().GET('/api/items');

  expect(fetchStub).toHaveBeenCalledOnce();
  const [request, init] = fetchStub.mock.calls[0];
  expect(request.url).toBe(new URL('/api/items', globalThis.location.origin).href);
  expect(init).toEqual({ cache: 'no-store' });
  expect(request.headers.has('Authorization')).toBe(false);
  expect(response.status).toBe(200);
  expect(data?.items).toEqual(['a']);
});

test('a product passes its own base URL, fetch and per-request bearer token; writes keep the default cache policy', async () => {
  const send = vi.fn(async (_request: Request, _init?: RequestInit) => new Response(null, { status: 204 }));
  let calls = 0;
  const client = createProductClient<Paths>({
    baseUrl: 'https://observe.example.test',
    fetch: send,
    getToken: async () => `token-${++calls}`,
  });

  await client.POST('/api/items', { body: { name: 'x' } });
  await client.POST('/api/items', { body: { name: 'y' } });

  const [first, firstInit] = send.mock.calls[0];
  expect(first.url).toBe('https://observe.example.test/api/items');
  expect(first.method).toBe('POST');
  expect(firstInit).toBeUndefined();
  expect(first.headers.get('Authorization')).toBe('Bearer token-1');
  expect(send.mock.calls[1][0].headers.get('Authorization')).toBe('Bearer token-2');
});

test('no token means an unauthenticated request', async () => {
  const send = vi.fn(async (_request: Request, _init?: RequestInit) => json({ items: [] }));
  await createProductClient<Paths>({ baseUrl: 'https://x.test', fetch: send, getToken: () => null }).GET('/api/items');
  expect(send.mock.calls[0][0].headers.has('Authorization')).toBe(false);
});

test('unwrap returns the data, an empty success as undefined, and throws an ApiError carrying the status and body', async () => {
  const ok = createProductClient<Paths>({ baseUrl: 'https://x.test', fetch: async () => json({ items: ['a'] }) });
  expect(unwrap(await ok.GET('/api/items')).items).toEqual(['a']);

  const empty = createProductClient<Paths>({ baseUrl: 'https://x.test', fetch: async () => new Response(null, { status: 204 }) });
  expect(unwrap(await empty.POST('/api/items', { body: { name: 'x' } }))).toBeUndefined();

  const failing = createProductClient<Paths>({ baseUrl: 'https://x.test', fetch: async () => json({ title: 'unavailable' }, 503) });
  const error = await Promise.resolve(failing.GET('/api/items'))
    .then(unwrap)
    .catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ name: 'ApiError', status: 503, body: { title: 'unavailable' }, message: 'request failed: 503' });
});

test('a failed response with no body still throws', () => {
  const response = new Response(null, { status: 500 });
  expect(() => unwrap({ response })).toThrow('request failed: 500');
});
