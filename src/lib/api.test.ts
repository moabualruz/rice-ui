import { afterEach, expect, test, vi } from 'vitest';

import { getFrontier } from './api';

afterEach(() => vi.unstubAllGlobals());

test('getFrontier unwraps the items array', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ items: [{ id: 'a' }] })));
  vi.stubGlobal('fetch', fetchMock);

  const items = await getFrontier();

  expect(items).toEqual([{ id: 'a' }]);
  expect(fetchMock).toHaveBeenCalledWith('/api/frontier');
});

test('getFrontier scopes the query and defaults missing items to empty', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({})));
  vi.stubGlobal('fetch', fetchMock);

  const items = await getFrontier('ws/main');

  expect(items).toEqual([]);
  expect(fetchMock).toHaveBeenCalledWith('/api/frontier?scope=ws%2Fmain');
});

test('getFrontier throws on a non-ok response', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 500 })));

  await expect(getFrontier()).rejects.toThrow('frontier request failed: 500');
});
