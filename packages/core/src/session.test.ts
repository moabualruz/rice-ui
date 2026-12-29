import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { ApiError, createProductClient, unwrap } from './client';
import { createMemoryTokenStore, createSession, createWebSession, SessionError } from './session';
import { subscribe } from './sse';
import { useLoad } from './useLoad';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const denied = { class: 'denied', code: 'session-revoked', message: 'access removed', correlationId: 'fixture-correlation' };
interface Paths {
  '/items': {
    get: { responses: { 200: { content: { 'application/json': { value: string } } } } };
    post: { responses: { 200: { content: { 'application/json': unknown } } } };
  };
}

afterEach(() => vi.useRealTimers());

test('memory tokens stay in memory and session transitions publish stable snapshots without tokens', async () => {
  const store = createMemoryTokenStore();
  const changes = vi.fn();
  const session = createSession({ store, onStateChange: changes });
  const listener = vi.fn();
  const detach = session.subscribe(listener);
  expect(session.getSnapshot()).toEqual({ state: 'anonymous', revision: 0, epoch: 0 });
  expect(session.getSnapshot()).toBe(session.getSnapshot());
  expect(await session.getToken()).toBeNull();
  await session.authenticate('fixture-token');
  expect(await session.getToken()).toBe('fixture-token');
  expect(session.getSnapshot().state).toBe('authenticated');
  await session.invalidate('revoked');
  expect(await session.getToken()).toBeNull();
  expect(await store.get()).toBeNull();
  expect(await session.refresh()).toBe(false);
  await expect(session.authorize(new Request('https://product.test'))).rejects.toThrow('session-inactive');
  detach();
  await session.invalidate('anonymous');
  expect(listener).toHaveBeenCalledTimes(2);
  expect(changes).toHaveBeenCalledTimes(3);
  expect(JSON.stringify(changes.mock.calls)).not.toContain('fixture-token');
  await expect(session.authenticate()).rejects.toBeInstanceOf(SessionError);
});

test('refresh is single-flight, and cannot resurrect a revoked session even after storage has started', async () => {
  let complete!: (value: string) => void;
  const refresh = vi.fn(
    () =>
      new Promise<string>((resolve) => {
        complete = resolve;
      }),
  );
  const store = createMemoryTokenStore();
  const session = createSession({ store, refresh });
  await session.authenticate('fixture-old');
  const a = session.refresh();
  const b = session.refresh();
  expect(a).toBe(b);
  await session.invalidate('revoked');
  complete('fixture-new');
  expect(await a).toBe(false);
  expect(await store.get()).toBeNull();
  expect(refresh).toHaveBeenCalledOnce();

  let finishWrite!: () => void;
  const held = createMemoryTokenStore();
  const racing = createSession({
    store: {
      ...held,
      async set(token) {
        await new Promise<void>((resolve) => {
          finishWrite = resolve;
        });
        held.set(token);
      },
    },
  });
  const login = racing.authenticate('fixture-racing');
  await vi.waitFor(() => expect(finishWrite).toBeTypeOf('function'));
  const invalidate = racing.invalidate('denied');
  finishWrite();
  await Promise.all([login, invalidate]);
  expect(racing.getSnapshot().state).toBe('denied');
  expect(await held.get()).toBeNull();
});

test('storage failures are sanitized, queued operations recover, and refresh errors fail closed', async () => {
  const store = createMemoryTokenStore();
  const get = vi.fn().mockRejectedValueOnce(new Error('fixture-secret')).mockResolvedValueOnce('fixture-token');
  const session = createSession({
    store: { ...store, get },
    refresh: async () => {
      throw new Error('fixture-secret');
    },
  });
  await expect(session.getToken()).rejects.toThrow('session-storage');
  expect(await session.getToken()).toBe('fixture-token');
  expect(await session.refresh()).toBe(false);
  expect(await createSession({ store, refresh: () => null }).refresh()).toBe(false);
});

test('a token read that races revocation cannot authorize a late request', async () => {
  let finish!: (token: string) => void;
  const session = createSession({
    store: {
      get: () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
      set: () => {},
      clear: () => {},
    },
  });
  const read = session.getToken();
  await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
  const invalidate = session.invalidate('expired');
  finish('fixture-token');
  expect(await read).toBeNull();
  await invalidate;
});

test('a session retries a 401 once after refresh and returns an unchanged product response', async () => {
  const store = createMemoryTokenStore();
  const session = createSession({ store, refresh: () => 'fixture-refreshed' });
  await session.authenticate('fixture-old');
  const fetch = vi.fn(async (request: Request) => (request.headers.get('Authorization') === 'Bearer fixture-old' ? json(denied, 401) : json({ value: 'fresh' })));
  const client = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch });
  expect(unwrap(await client.GET('/items'))).toEqual({ value: 'fresh' });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(await store.get()).toBe('fixture-refreshed');
  expect(() => createProductClient({ session, getToken: () => 'fixture-invalid' })).toThrow('session owns');
  expect(() => subscribe('https://product.test/watch', { session, getToken: () => null, onEvent() {} })).toThrow('session owns');
});

test.each([401, 403])('after a 200, %i clears storage, closes SSE, marks cached queries stale and preserves the product error body', async (status) => {
  const store = createMemoryTokenStore();
  const session = createSession({ store });
  await session.authenticate('fixture-token');
  let refuse = false;
  const api = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch: async () => (refuse ? json(denied, status) : json({ value: 'cached' })) });
  const streamFetch = vi.fn(
    (_url: string, init: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('closed', 'AbortError')));
        resolve(
          new Response(
            new ReadableStream({
              start(controller) {
                init.signal?.addEventListener('abort', () => controller.close());
              },
            }),
            { headers: { 'content-type': 'text/event-stream' } },
          ),
        );
      }),
  );
  const handle = subscribe('https://product.test/watch', { session, fetch: streamFetch, onEvent() {} });
  const { result, rerender, unmount } = renderHook(({ rev }) => useLoad(() => api.GET('/items').then(unwrap), [rev], true, [], { session }), { initialProps: { rev: 0 } });
  await vi.waitFor(() => expect(result.current.data).toEqual({ value: 'cached' }));
  expect(result.current.stale).toBe(false);
  await vi.waitFor(() => expect(handle.state).toBe('open'));
  refuse = true;
  rerender({ rev: 1 });
  await vi.waitFor(() => expect(result.current.loadError?.code).toBe('session-revoked'));
  expect(result.current.data).toEqual({ value: 'cached' });
  expect(result.current.stale).toBe(true);
  expect(session.getSnapshot().state).toBe(status === 401 ? 'revoked' : 'denied');
  expect(session.getSnapshot().failure?.body).toEqual(denied);
  expect(await store.get()).toBeNull();
  expect(handle.state).toBe('closed');
  expect(streamFetch.mock.calls[0][1].signal?.aborted).toBe(true);
  await expect(api.GET('/items')).rejects.toThrow('session-inactive');
  unmount();
  handle.close();
});

test('a repeated 401 ends refresh and the token is redacted from ApiError.message, not rewritten in its body', async () => {
  const session = createSession({ store: createMemoryTokenStore(), refresh: () => 'fixture-new-token' });
  await session.authenticate('fixture-old-token');
  const body = { ...denied, message: 'fixture-old-token and fixture-new-token refused' };
  const fetch = vi.fn(async () => json(body, 401));
  const api = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch });
  let failure: unknown;
  try {
    unwrap(await api.GET('/items'));
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(ApiError);
  expect((failure as ApiError).body).toEqual(body);
  expect((failure as ApiError).message).toBe('[redacted] and [redacted] refused');
  expect(String(failure)).not.toContain('fixture-new-token');
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('cookie mode sends only same-origin credentials and a mandatory configurable CSRF value on writes', async () => {
  const session = createWebSession({ origin: 'https://product.test', csrf: () => 'fixture-csrf', header: 'X-Product-CSRF' });
  await session.authenticate();
  const send = vi.fn(async (_request: Request, _init?: RequestInit) => json({ value: 'cookie' }));
  const api = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch: send });
  await api.GET('/items');
  await api.POST('/items');
  expect(send.mock.calls[0][0].headers.has('Authorization')).toBe(false);
  expect(send.mock.calls[0][0].headers.has('X-Product-CSRF')).toBe(false);
  expect(send.mock.calls[1][0].headers.get('X-Product-CSRF')).toBe('fixture-csrf');
  expect(send.mock.calls[1][1]?.credentials).toBe('same-origin');
  expect(await session.getToken()).toBeNull();
  await expect(createProductClient<Paths>({ baseUrl: 'https://other.test', session, fetch: send }).GET('/items')).rejects.toThrow('session-origin');
  const missing = createWebSession({ origin: 'https://product.test', csrf: () => null });
  await expect(missing.authorize(new Request('https://product.test/items', { method: 'POST' }))).rejects.toThrow('session-csrf');
  const defaultHeader = createWebSession({ csrf: () => 'fixture-csrf' });
  const request = new Request(new URL('/items', globalThis.location.origin), { method: 'POST' });
  await defaultHeader.authorize(request);
  expect(request.headers.get('X-CSRF-Token')).toBe('fixture-csrf');
});

test('late data cannot land after invalidation and successful reauthentication reloads once', async () => {
  let answer!: (value: string) => void;
  const session = createSession({ store: createMemoryTokenStore() });
  await session.authenticate('fixture-token');
  const load = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          answer = resolve;
        }),
    )
    .mockResolvedValue('new session data');
  const { result, unmount } = renderHook(() => useLoad(load, [], true, [], { session }));
  await act(async () => {
    await session.invalidate('expired');
    answer('old session data');
  });
  expect(result.current.data).toBeNull();
  await act(async () => session.authenticate('fixture-relogin'));
  await vi.waitFor(() => expect(result.current.data).toBe('new session data'));
  expect(load).toHaveBeenCalledTimes(2);
  unmount();
});

test.each(['logout', 'replacement'])('a refresh cannot overwrite a shared store after %s', async (action) => {
  const store = createMemoryTokenStore();
  let finish!: (value: string) => void;
  const pending = new Promise<string>((resolve) => (finish = resolve));
  const refresh = vi.fn(() => pending);
  const first = createSession({ store, refresh });
  const second = createSession({ store, refresh });
  await first.authenticate('fixture-old');
  await second.authenticate('fixture-old');
  const results = Promise.all([first.refresh(), second.refresh()]);
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
  if (action === 'logout') await first.invalidate('anonymous');
  else await first.authenticate('fixture-other');
  finish('fixture-new');
  expect(await results).toEqual([false, false]);
  expect((await store.get()) === (action === 'logout' ? null : 'fixture-other')).toBe(true);
});

test.each(['success', 'empty', 'error'])('a late refresh (%s) cannot clear a replacement through the original unauthorized response', async (outcome) => {
  const store = createMemoryTokenStore();
  let finish!: (value: string) => void;
  const refresh = vi.fn(async () => {
    const value = await new Promise<string>((resolve) => (finish = resolve));
    if (outcome === 'error') throw new Error('Failed');
    return outcome === 'empty' ? null : value;
  });
  const session = createSession({ store, refresh });
  await session.authenticate('initial');
  const client = createProductClient<Paths>({ baseUrl: window.location.origin, session, fetch: async () => json({}, 401) });
  const request = client.GET('/items');
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  await store.set('replacement');
  finish('late');
  await request;
  expect((await store.get()) === 'replacement').toBe(true);
  expect(await session.getToken()).toBeNull();
});

test('a cookie session, which stores no credential, still refreshes', async () => {
  const store = createMemoryTokenStore();
  const refresh = vi.fn(() => 'renewed');
  const session = createSession({ store, refresh, cookie: { origin: window.location.origin, csrf: () => 'fixture-csrf' } });
  await session.authenticate();
  expect(await session.refresh()).toBe(true);
  expect(refresh).toHaveBeenCalledOnce();
  expect(session.getSnapshot().state).toBe('authenticated');
});
