import { afterEach, expect, test, vi } from 'vitest';
import { client } from './client';

afterEach(() => vi.unstubAllGlobals());

test('typed client uses the page origin and current global fetch', async () => {
  let requestURL = '';
  const fetchStub = vi.fn(async (request: Request) => {
    requestURL = request.url;
    return new Response(
      JSON.stringify({ sources: [] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  });
  vi.stubGlobal('fetch', fetchStub);

  const { data, response } = await client.GET('/api/sources');

  expect(fetchStub).toHaveBeenCalledOnce();
  expect(requestURL).toBe(new URL('/api/sources', globalThis.location.origin).href);
  expect(response.status).toBe(200);
  expect(data?.sources).toEqual([]);
});
