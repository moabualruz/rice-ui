import { keepPreviousData, QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { ApiError, createProductClient, unwrap } from './client.js';
import { boundedPageSize, clearPagedQueries, invalidatePagedQueries, usePagedQuery } from './pagedQuery.js';
import { createMemoryTokenStore, createSession } from './session.js';

const wrapperFor =
  (client: QueryClient) =>
  ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

test('bounded page query loads on demand, deduplicates stable IDs and evicts old retained pages', async () => {
  const fetchPage = vi.fn(async ({ page_token, signal }: { page_size: number; page_token?: string; signal: AbortSignal }) => {
    expect(signal).toBeInstanceOf(AbortSignal);
    if (page_token === 'opaque-2')
      return {
        items: [
          { id: 'b', value: 2 },
          { id: 'c', value: 3 },
        ],
        next_page_token: 'opaque-3',
      };
    if (page_token === 'opaque-3') return { items: [{ id: 'd', value: 4 }], next_page_token: '' };
    return {
      items: [
        { id: 'a', value: 1 },
        { id: 'b', value: 1 },
      ],
      next_page_token: 'opaque-2',
    };
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(
    () =>
      usePagedQuery({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope: 'inventory:read',
        resource: 'items',
        fetchPage,
        getItemId: (item) => item.id,
        pageSize: 800,
        retainedPages: 2,
      }),
    { wrapper: wrapperFor(queryClient) },
  );

  await waitFor(() => expect(result.current.items).toHaveLength(2));
  expect(fetchPage).toHaveBeenCalledTimes(1);
  expect(fetchPage.mock.calls[0][0]).toMatchObject({ page_size: 200 });
  expect(result.current.hasNextPage).toBe(true);

  await result.current.loadNextPage();
  await waitFor(() => expect(result.current.items.map(({ id }) => id)).toEqual(['a', 'b', 'c']));
  expect(fetchPage).toHaveBeenCalledTimes(2);
  expect(fetchPage.mock.calls[1][0]).toMatchObject({ page_size: 200, page_token: 'opaque-2' });
  await result.current.loadNextPage();
  await waitFor(() => expect(result.current.items.map(({ id }) => id)).toEqual(['b', 'c', 'd']));
  expect(result.current.data?.pages).toHaveLength(2);
  expect(fetchPage.mock.calls[2][0]).toMatchObject({ page_token: 'opaque-3' });
  expect(result.current.hasNextPage).toBe(false);
});

test('invalidation during the first load reads the changed state even if the old request ignores cancellation', async () => {
  const queryClient = new QueryClient();
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => (finish = resolve));
  let value = 'old';
  const fetchPage = vi.fn(async () => {
    const row = value;
    if (row === 'old') await pending;
    return { items: [row], next_page_token: '' };
  });
  const { result } = renderHook(
    () => usePagedQuery({ origin: 'https://api.example.test', principal: 'user-1', scope: 'items:read', resource: 'items', fetchPage, getItemId: (row) => row }),
    { wrapper: wrapperFor(queryClient) },
  );
  expect(fetchPage).toHaveBeenCalledOnce();
  value = 'new';
  await act(async () => {
    const invalidation = invalidatePagedQueries(queryClient, 'items');
    await Promise.resolve();
    finish();
    await invalidation;
  });
  expect(fetchPage).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(result.current.items).toEqual(['new']));
});

test.each([{ tokens: ['c1'] }, { tokens: ['c1', 'c2'] }])('a repeated cursor stops pagination after $tokens', async ({ tokens }) => {
  const queryClient = new QueryClient();
  const fetchPage = vi.fn(async ({ page_token }: { page_token?: string }) => ({
    items: [page_token ?? 'first'],
    next_page_token: page_token === 'c1' && tokens.length === 2 ? 'c2' : 'c1',
  }));
  const { result } = renderHook(
    () =>
      usePagedQuery({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope: 'items:read',
        resource: 'items',
        fetchPage,
        getItemId: (row) => row,
        retainedPages: tokens.length,
      }),
    { wrapper: wrapperFor(queryClient) },
  );
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  for (const token of tokens) {
    await act(async () => {
      await result.current.loadNextPage();
    });
    expect(fetchPage.mock.calls.at(-1)?.[0].page_token).toBe(token);
  }
  await waitFor(() => expect(result.current.hasNextPage).toBe(false));
  expect(result.current.isFetchNextPageError).toBe(true);
  expect(result.current.error?.message).toMatch(/cursor/i);
  expect(result.current.items).toContain('first');
  await result.current.loadNextPage();
  expect(fetchPage).toHaveBeenCalledTimes(tokens.length + 1);
});

test('a cursor cycle outlives page eviction but not a restart', async () => {
  const client = new QueryClient();
  const fetchPage = vi.fn(async ({ page_token }: { page_token?: string }) => ({
    items: [page_token ?? 'first'],
    next_page_token: page_token === 'a' ? 'b' : page_token === 'b' ? 'c' : 'a',
  }));
  const { result } = renderHook(
    () => usePagedQuery({ origin: 'example', principal: 'user', scope: 'read', resource: 'items', fetchPage, getItemId: (row) => row, retainedPages: 1 }),
    { wrapper: wrapperFor(client) },
  );
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  for (const token of ['a', 'b', 'c']) {
    await act(async () => {
      await result.current.loadNextPage();
    });
    expect(fetchPage.mock.calls.at(-1)?.[0].page_token).toBe(token);
  }
  await waitFor(() => expect(result.current.isFetchNextPageError).toBe(true));
  expect(result.current.hasNextPage).toBe(false);
  expect(result.current.items).toEqual(['b']);
  await act(() => invalidatePagedQueries(client, 'items'));
  await waitFor(() => expect(result.current.items).toEqual(['first']));
  expect(result.current.hasNextPage).toBe(true);
});

test('loadNextPage waits for an active refresh before loading the next page', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let refresh: ((page: { items: { id: string }[]; next_page_token: string }) => void) | undefined;
  let calls = 0;
  const fetchPage = vi.fn(({ page_token }: { page_size: number; page_token?: string; signal: AbortSignal }) => {
    calls += 1;
    if (calls === 1) return Promise.resolve({ items: [{ id: 'old' }], next_page_token: 'cursor-next' });
    if (!page_token) return new Promise<{ items: { id: string }[]; next_page_token: string }>((resolve) => (refresh = resolve));
    return Promise.resolve({ items: [{ id: 'next' }], next_page_token: '' });
  });
  const { result } = renderHook(
    () =>
      usePagedQuery({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope: 'items:read',
        resource: 'items',
        fetchPage,
        getItemId: (item) => item.id,
      }),
    { wrapper: wrapperFor(queryClient) },
  );
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'old' }]));

  const invalidation = invalidatePagedQueries(queryClient, 'items');
  await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
  let nextPage: Promise<unknown> | undefined;
  await act(async () => {
    nextPage = result.current.loadNextPage();
  });
  expect(fetchPage).toHaveBeenCalledTimes(2);
  expect(refresh).toBeDefined();
  await act(async () => {
    refresh?.({ items: [{ id: 'fresh' }], next_page_token: 'cursor-next' });
    await Promise.all([invalidation, nextPage]);
  });

  await waitFor(() => expect(result.current.items).toEqual([{ id: 'fresh' }, { id: 'next' }]));
  expect(fetchPage).toHaveBeenCalledTimes(3);
  expect(fetchPage.mock.calls[2][0]).toMatchObject({ page_token: 'cursor-next' });
});

test('cursor requests include filter and ordering, retain bounded pages and do not retry auth errors', async () => {
  const authError = Object.assign(new Error('denied'), { status: 403 });
  const fetchPage = vi.fn().mockRejectedValue(authError);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  const { result } = renderHook(
    () =>
      usePagedQuery<{ id: string }>({
        origin: 'https://api.example.test',
        principal: 'user-2',
        scope: 'inventory:read',
        resource: 'items',
        fetchPage,
        getItemId: (item) => item.id,
        pageSize: 25,
        filter: 'state=ready',
        orderBy: 'created_at desc',
        retainedPages: 2,
      }),
    { wrapper: wrapperFor(queryClient) },
  );

  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(fetchPage).toHaveBeenCalledTimes(1);
  expect(result.current.retainedPages).toBe(2);
  expect(fetchPage.mock.calls[0][0]).toMatchObject({ page_size: 25, filter: 'state=ready', order_by: 'created_at desc' });
});

test('query identity changes cancel stale requests, reset the page chain and drop old cached pages', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let firstSignal: AbortSignal | undefined;
  const fetchPage = vi.fn(({ signal }: { signal: AbortSignal }) => {
    if (!firstSignal) {
      firstSignal = signal;
      return new Promise<{ items: { id: string }[]; next_page_token: string }>((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))),
      );
    }
    return Promise.resolve({ items: [{ id: 'new-scope' }], next_page_token: '' });
  });
  const { result, rerender } = renderHook(
    ({ scope }) =>
      usePagedQuery({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope,
        resource: 'items',
        fetchPage,
        getItemId: (item) => item.id,
      }),
    { initialProps: { scope: 'inventory:read' }, wrapper: wrapperFor(queryClient) },
  );
  await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1));
  rerender({ scope: 'inventory:admin' });
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'new-scope' }]));
  await waitFor(() => expect(firstSignal?.aborted).toBe(true));
  expect(fetchPage).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(queryClient.getQueryCache().findAll({ queryKey: ['rice-page', 'items', 'https://api.example.test', 'user-1'] })).toHaveLength(1));
});

test('query identity changes never expose previous-data placeholders to a blocked session', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, placeholderData: keepPreviousData } } });
  const blockedSession = createSession({ store: createMemoryTokenStore() });
  await blockedSession.invalidate('revoked');
  const fetchPage = vi.fn(async () => ({ items: [{ id: 'previous-principal' }], next_page_token: '' }));
  const initialProps: { session?: ReturnType<typeof createSession> } = { session: undefined };
  const { result, rerender } = renderHook(
    ({ session }: { session?: ReturnType<typeof createSession> }) =>
      usePagedQuery({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope: 'items:read',
        resource: 'items',
        session,
        fetchPage,
        getItemId: (item) => item.id,
      }),
    { initialProps, wrapper: wrapperFor(queryClient) },
  );
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'previous-principal' }]));

  rerender({ session: blockedSession });

  expect(result.current.items).toEqual([]);
  expect(result.current.isPlaceholderData).toBe(false);
  expect(fetchPage).toHaveBeenCalledOnce();
});

test('replacing an authenticated session with identical counters never reuses its pages', async () => {
  const first = createSession({ store: createMemoryTokenStore() });
  const second = createSession({ store: createMemoryTokenStore() });
  await act(async () => {
    await first.authenticate('synthetic-session-one');
    await second.authenticate('synthetic-session-two');
  });
  expect(first.getSnapshot()).toMatchObject({ epoch: second.getSnapshot().epoch, revision: second.getSnapshot().revision });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const fetchPage = vi.fn(async () => ({ items: [{ id: 'current-session' }], next_page_token: '' }));
  const { result, rerender } = renderHook(
    ({ session }) =>
      usePagedQuery({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope: 'items:read',
        resource: 'items',
        session,
        fetchPage,
        getItemId: (row) => row.id,
      }),
    { initialProps: { session: first }, wrapper: wrapperFor(queryClient) },
  );
  await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1));
  rerender({ session: second });
  await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
  expect(result.current.items).toEqual([{ id: 'current-session' }]);
  await waitFor(() => expect(queryClient.getQueryCache().findAll({ queryKey: ['rice-page', 'items'] })).toHaveLength(1));
});

test('a real client 403 remains visible after the session blocks and disables the new query key', async () => {
  interface Paths {
    '/items': { get: { responses: { 200: { content: { 'application/json': { items: { id: string }[]; next_page_token: string } } } } } };
  }
  const session = createSession({ store: createMemoryTokenStore() });
  await session.authenticate('public-session-token');
  const body = { class: 'denied', code: 'scope-missing', message: 'The caller lacks access.', correlationId: 'public-fixture' };
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status: 403, headers: { 'content-type': 'application/json' } }));
  const client = createProductClient<Paths>({ baseUrl: 'https://api.example.test', session, fetch });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(
    () =>
      usePagedQuery<{ id: string }>({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope: 'items:read',
        resource: 'items',
        session,
        fetchPage: async ({ signal }) => unwrap<{ items: { id: string }[]; next_page_token: string }>(await client.GET('/items', { signal })),
        getItemId: (item) => item.id,
      }),
    { wrapper: wrapperFor(queryClient) },
  );

  await waitFor(() => expect(result.current.error).toMatchObject({ status: 403, error: { code: 'scope-missing' } }));
  expect(session.getSnapshot().state).toBe('denied');
  expect(result.current).toMatchObject({ status: 'error', isError: true, isPending: false, isLoading: false });
  expect(result.current.items).toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('manual refetch cannot call the page loader after session revocation', async () => {
  const session = createSession({ store: createMemoryTokenStore() });
  await act(async () => session.authenticate('synthetic-session-token'));
  const fetchPage = vi.fn(async () => ({ items: [{ id: 'session-item' }], next_page_token: '' }));
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(
    () =>
      usePagedQuery({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope: 'items:read',
        resource: 'items',
        session,
        fetchPage,
        getItemId: (row) => row.id,
      }),
    { wrapper: wrapperFor(queryClient) },
  );
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'session-item' }]));
  await act(async () => session.invalidate('revoked'));
  await waitFor(() => expect(result.current.items).toEqual([]));

  await act(async () => {
    await result.current.refetch();
  });

  expect(fetchPage).toHaveBeenCalledOnce();
  expect(result.current.items).toEqual([]);
});

test('retryable page errors honor retryAfterMs before retrying', async () => {
  vi.useFakeTimers();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let unmount = () => {};
  try {
    const fetchPage = vi
      .fn<() => Promise<{ items: { id: string }[]; next_page_token: string }>>()
      .mockRejectedValueOnce(new ApiError(503, undefined, 'temporarily unavailable', 2_000))
      .mockResolvedValueOnce({ items: [{ id: 'recovered' }], next_page_token: '' });
    const hook = renderHook(
      () =>
        usePagedQuery<{ id: string }>({
          origin: 'https://api.example.test',
          principal: 'user-1',
          scope: 'items:read',
          resource: 'items',
          fetchPage,
          getItemId: (item) => item.id,
        }),
      { wrapper: wrapperFor(queryClient) },
    );
    unmount = hook.unmount;

    await act(async () => {});
    expect(fetchPage).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_999);
    });
    expect(fetchPage).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetchPage).toHaveBeenCalledTimes(2);
  } finally {
    unmount();
    queryClient.clear();
    vi.useRealTimers();
  }
});

test('invalidation restarts an evicted cursor chain from the first page', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let revision = 0;
  const fetchPage = vi.fn(({ page_token }: { page_size: number; page_token?: string; signal: AbortSignal }) => {
    if (revision > 0 && page_token) return Promise.reject(new ApiError(400, undefined, 'invalidated page token'));
    if (page_token === 'cursor-next') return Promise.resolve({ items: [{ id: 'old-second' }], next_page_token: '' });
    return Promise.resolve({ items: [{ id: revision === 0 ? 'old-first' : 'fresh-first' }], next_page_token: revision === 0 ? 'cursor-next' : '' });
  });
  const { result } = renderHook(
    () =>
      usePagedQuery({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope: 'items:read',
        resource: 'items',
        fetchPage,
        getItemId: (item) => item.id,
        retainedPages: 1,
      }),
    { wrapper: wrapperFor(queryClient) },
  );
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'old-first' }]));
  await waitFor(() => {
    expect(result.current.hasNextPage).toBe(true);
    expect(result.current.isFetching).toBe(false);
  });
  await act(async () => {
    await result.current.loadNextPage();
  });
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'old-second' }]));
  expect(result.current.data?.pageParams).toEqual(['cursor-next']);

  revision += 1;
  await invalidatePagedQueries(queryClient, 'items');
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'fresh-first' }]));
  expect(fetchPage).toHaveBeenCalledTimes(3);
  expect(fetchPage.mock.calls[2][0].page_token).toBeUndefined();
});

test('ordinary refetch restarts an evicted cursor chain after an invalid-page-token error', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let revision = 0;
  const invalidCursor = new ApiError(
    400,
    { type: 'https://example.test/problems/invalid-page-token', title: 'Invalid page token', status: 400, code: 'invalid-page-token' },
    'invalid page token',
  );
  const fetchPage = vi.fn(({ page_token }: { page_size: number; page_token?: string; signal: AbortSignal }) => {
    if (revision > 0 && page_token) return Promise.reject(invalidCursor);
    if (page_token === 'cursor-next') return Promise.resolve({ items: [{ id: 'old-second' }], next_page_token: '' });
    return Promise.resolve({ items: [{ id: revision === 0 ? 'old-first' : 'fresh-first' }], next_page_token: revision === 0 ? 'cursor-next' : '' });
  });
  const { result } = renderHook(
    () =>
      usePagedQuery({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope: 'items:read',
        resource: 'items',
        fetchPage,
        getItemId: (item) => item.id,
        retainedPages: 1,
      }),
    { wrapper: wrapperFor(queryClient) },
  );
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'old-first' }]));
  await act(async () => {
    await result.current.loadNextPage();
  });
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'old-second' }]));

  revision += 1;
  await act(async () => {
    await result.current.refetch();
  });
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'fresh-first' }]));
  expect(fetchPage).toHaveBeenCalledTimes(4);
  expect(fetchPage.mock.calls[2][0].page_token).toBe('cursor-next');
  expect(fetchPage.mock.calls[3][0].page_token).toBeUndefined();
});

test.each([
  { retainedPages: 1, expectedPageParams: ['cursor-first'] },
  { retainedPages: 2, expectedPageParams: [undefined, 'cursor-first'] },
])('an expired next-page cursor recovers with retainedPages=$retainedPages', async ({ retainedPages, expectedPageParams }) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let cursorExpired = false;
  const invalidCursor = new ApiError(
    400,
    { type: 'https://example.test/problems/invalid-page-token', title: 'Invalid page token', status: 400, code: 'invalid-page-token' },
    'invalid page token',
  );
  const fetchPage = vi.fn(({ page_token }: { page_size: number; page_token?: string; filter?: string; order_by?: string; signal: AbortSignal }) => {
    if (cursorExpired && page_token) return Promise.reject(invalidCursor);
    if (page_token === 'cursor-first') return Promise.resolve({ items: [{ id: 'old-second' }], next_page_token: 'cursor-expired' });
    return Promise.resolve({ items: [{ id: cursorExpired ? 'fresh-first' : 'old-first' }], next_page_token: cursorExpired ? '' : 'cursor-first' });
  });
  const { result } = renderHook(
    () =>
      usePagedQuery({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope: 'items:read',
        resource: 'items',
        fetchPage,
        getItemId: (item) => item.id,
        filter: 'name = "matched"',
        orderBy: 'name desc',
        retainedPages,
      }),
    { wrapper: wrapperFor(queryClient) },
  );
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'old-first' }]));
  await act(async () => {
    await result.current.loadNextPage();
  });
  await waitFor(() => expect(result.current.items.at(-1)).toEqual({ id: 'old-second' }));
  expect(result.current.data?.pageParams).toEqual(expectedPageParams);

  cursorExpired = true;
  await act(async () => {
    await result.current.loadNextPage();
  });
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'fresh-first' }]));
  expect(result.current.data?.pageParams).toEqual([undefined]);
  expect(result.current.items).not.toContainEqual({ id: 'old-second' });
  expect(fetchPage).toHaveBeenCalledTimes(4);
  expect(fetchPage.mock.calls[2][0]).toMatchObject({ page_token: 'cursor-expired', filter: 'name = "matched"', order_by: 'name desc' });
  expect(fetchPage.mock.calls[3][0]).toMatchObject({ filter: 'name = "matched"', order_by: 'name desc' });
  expect(fetchPage.mock.calls[3][0].page_token).toBeUndefined();
});

test('invalidation marks resource pages stale and clearing removes them', async () => {
  const queryClient = new QueryClient();
  const itemsKey = ['rice-page', 'items', 'https://api.example.test'];
  queryClient.setQueryData(itemsKey, { pages: [{ items: [{ id: 'secret-to-user' }] }], pageParams: [undefined] });
  queryClient.setQueryData(['rice-page', 'reports'], { pages: [], pageParams: [] });
  await invalidatePagedQueries(queryClient, 'items');
  expect(queryClient.getQueryState(itemsKey)?.isInvalidated).toBe(true);
  await clearPagedQueries(queryClient, 'items');
  expect(queryClient.getQueryData(itemsKey)).toBeUndefined();
  expect(queryClient.getQueryData(['rice-page', 'reports'])).toBeDefined();
});

test('clearing pages hides mounted rows without immediately refetching them', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const fetchPage = vi.fn(async () => ({ items: [{ id: 'secret-to-user' }], next_page_token: '' }));
  const { result } = renderHook(
    () =>
      usePagedQuery({
        origin: 'https://api.example.test',
        principal: 'user-1',
        scope: 'items:read',
        resource: 'items',
        fetchPage,
        getItemId: (row) => row.id,
      }),
    { wrapper: wrapperFor(queryClient) },
  );
  await waitFor(() => expect(result.current.items).toEqual([{ id: 'secret-to-user' }]));
  await act(async () => {
    await clearPagedQueries(queryClient, 'items');
  });
  await waitFor(() => expect(result.current.items).toEqual([]));
  expect(fetchPage).toHaveBeenCalledOnce();
});

test('clearing keeps a disabled but observed page query in the cache so its gc timer stays cancellable', async () => {
  vi.useFakeTimers();
  try {
    const queryClient = new QueryClient();
    const queryKey = ['rice-page', 'items', 'https://api.example.test'];
    queryClient.setQueryData(queryKey, { pages: [{ items: [{ id: 'secret-to-user' }] }], pageParams: [undefined] });
    const unsubscribe = new QueryObserver(queryClient, { queryKey, enabled: false }).subscribe(() => {});
    const query = queryClient.getQueryCache().find({ queryKey, exact: true });

    await clearPagedQueries(queryClient, 'items');
    expect(queryClient.getQueryCache().find({ queryKey, exact: true })).toBe(query);
    expect(queryClient.getQueryData(queryKey)).toBeUndefined();

    unsubscribe();
    queryClient.clear();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

test('changing one shared observer filter preserves the other observer for invalidation', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let count = 0;
  const fetchPage = vi.fn(async ({ filter }: { page_size: number; filter?: string; signal: AbortSignal }) => ({
    items: [{ id: `${filter ?? 'all'}-${++count}` }],
    next_page_token: '',
  }));
  const options = {
    origin: 'https://api.example.test',
    principal: 'user-1',
    scope: 'items:read',
    resource: 'items',
    fetchPage,
    getItemId: (item: { id: string }) => item.id,
  };
  const shared = renderHook(({ filter }) => usePagedQuery({ ...options, filter }), { initialProps: { filter: undefined as string | undefined }, wrapper: wrapperFor(queryClient) });
  const remaining = renderHook(() => usePagedQuery(options), { wrapper: wrapperFor(queryClient) });
  await waitFor(() => expect(remaining.result.current.items).toEqual([{ id: 'all-1' }]));

  shared.rerender({ filter: 'ready' });
  await waitFor(() => expect(shared.result.current.items).toEqual([{ id: 'ready-2' }]));
  expect(remaining.result.current.items).toEqual([{ id: 'all-1' }]);
  await invalidatePagedQueries(queryClient, 'items');
  await waitFor(() => expect(remaining.result.current.items).toEqual([{ id: 'all-3' }]));
  expect(fetchPage).toHaveBeenCalledTimes(4);
});

test('page size defaults zero and omitted values to 50, caps at 200 and rejects invalid sizes', () => {
  expect(boundedPageSize()).toBe(50);
  expect(boundedPageSize(0)).toBe(50);
  expect(boundedPageSize(800)).toBe(200);
  expect(() => boundedPageSize(-1)).toThrow(RangeError);
  expect(() => boundedPageSize(1.5)).toThrow(RangeError);
});

test('pagination preserves a failed invalidation until the retained pages refresh', async () => {
  const client = new QueryClient();
  let reject!: (error: Error) => void;
  const pending = new Promise<void>((_, fail) => (reject = fail));
  let version = 'old';
  const fetchPage = vi.fn(async ({ page_token }: { page_token?: string }) => {
    if (!page_token && version === 'pending') await pending;
    return { items: [page_token ?? version], next_page_token: page_token ? '' : version };
  });
  const { result } = renderHook(() => usePagedQuery({ origin: '/api', principal: 'one', scope: 'read', resource: 'items', fetchPage, getItemId: (row) => row }), {
    wrapper: wrapperFor(client),
  });
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  version = 'pending';
  const failure = new ApiError(400, undefined, 'Refresh failed');
  await act(async () => {
    const invalidation = invalidatePagedQueries(client, 'items');
    await Promise.resolve();
    expect(fetchPage).toHaveBeenCalledTimes(2);
    const append = result.current.loadNextPage();
    reject(failure);
    await Promise.all([invalidation, append]);
  });
  expect(fetchPage).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(result.current.error).toBe(failure));
  await result.current.loadNextPage();
  expect(fetchPage.mock.calls.every(([request]) => !request.page_token)).toBe(true);
  version = 'new';
  await result.current.refetch();
  await result.current.loadNextPage();
  expect(fetchPage.mock.calls.at(-1)?.[0].page_token).toBe('new');
});
