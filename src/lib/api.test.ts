import { afterEach, expect, test, vi } from 'vitest';

import { getFrontier, mutate, putConfig, searchItems, watch } from './api';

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

test('mutate posts one batch as {mutations}', async () => {
  const fetchMock = vi.fn(async (_u: string, _i?: RequestInit) => new Response(JSON.stringify({ applied: 1 })));
  vi.stubGlobal('fetch', fetchMock);

  expect(await mutate([{ op: 'set-status', id: 'iss/1', status: 'done' }])).toEqual({ applied: 1 });
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('/api/mutate');
  expect(init?.method).toBe('POST');
  expect(JSON.parse(String(init?.body))).toEqual({ mutations: [{ op: 'set-status', id: 'iss/1', status: 'done' }] });
});

test('putConfig sends the bearer token and surfaces a rejection', async () => {
  const fetchMock = vi.fn(async (_u: string, _i?: RequestInit) => new Response('unauthorized\n', { status: 401 }));
  vi.stubGlobal('fetch', fetchMock);
  const cfg = { mode: 'solo', isolation: 'shared', addr: ':1', storePath: 'x.db', sources: [], slos: [] };

  await expect(putConfig(cfg, 'tok')).rejects.toThrow('config save failed: 401 unauthorized');
  const init = fetchMock.mock.calls[0][1];
  expect(init?.method).toBe('PUT');
  expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer tok');
});

test('watch fires on every change event (any kind) and is a no-op without EventSource', () => {
  expect(typeof EventSource).toBe('undefined');
  expect(watch(() => {})).toBeTypeOf('function');

  let source: { onmessage: ((e: unknown) => void) | null } | undefined;
  const close = vi.fn();
  vi.stubGlobal(
    'EventSource',
    class {
      onmessage: ((e: unknown) => void) | null = null;
      constructor() {
        source = this;
      }
      close = close;
    },
  );
  const onEvent = vi.fn();
  const stop = watch(onEvent);
  source!.onmessage!({ data: '{"kind":"set-status"}' });
  source!.onmessage!({ data: '{"kind":"a-kind-added-later"}' });
  expect(onEvent).toHaveBeenCalledTimes(2);
  stop();
  expect(close).toHaveBeenCalled();
});

test('searchItems queries /api/search with the scope and tolerates a null item list', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ items: null })));
  vi.stubGlobal('fetch', fetchMock);
  expect(await searchItems('web hook', 'ws:1')).toEqual([]);
  expect(fetchMock).toHaveBeenCalledWith('/api/search?q=web+hook&scope=ws%3A1');
});
