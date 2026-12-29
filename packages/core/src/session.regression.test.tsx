import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { createProductClient } from './client';
import { createMemoryTokenStore, createSession } from './session';
import { subscribe } from './sse';
import { useLoad } from './useLoad';

interface Paths {
  '/items': { get: { responses: { 200: { content: { 'application/json': unknown } } } } };
}
const denied = { class: 'denied', code: 'session-revoked', message: 'removed', correlationId: 'public-fixture' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function unfinished(status = 403) {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const response = new Response(
    new ReadableStream<Uint8Array>({
      start(value) {
        controller = value;
      },
    }),
    { status, headers: { 'content-type': 'application/json' } },
  );
  return {
    response,
    finish() {
      controller.enqueue(new TextEncoder().encode(JSON.stringify(denied)));
      controller.close();
    },
  };
}

test('reauthentication never returns the previous identity data as fresh while the new identity is loading', async () => {
  const session = createSession({ store: createMemoryTokenStore() });
  await session.authenticate('public-user-a');
  let finish!: (value: string) => void;
  const load = vi
    .fn()
    .mockResolvedValueOnce('private user A data')
    .mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
  const hook = renderHook(() => useLoad(load, [], true, [], { session }));
  await waitFor(() => expect(hook.result.current.data).toBe('private user A data'));
  await act(async () => session.invalidate('revoked'));
  await act(async () => session.authenticate('public-user-b'));
  expect(hook.result.current.data).toBeNull();
  await act(async () => finish('private user B data'));
  expect(hook.result.current.data).toBe('private user B data');
  expect(hook.result.current.stale).toBe(false);
  hook.unmount();
});

test('a late 401 from before logout never invokes refresh or restores the session', async () => {
  const store = createMemoryTokenStore();
  const refresh = vi.fn(() => 'public-refreshed');
  const session = createSession({ store, refresh });
  await session.authenticate('public-before-logout');
  let finish!: (response: Response) => void;
  const fetch = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValue(json({ value: 'retry' }));
  const client = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch });
  const request = client.GET('/items');
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  await session.invalidate('anonymous');
  finish(json(denied, 401));
  await request;
  expect(refresh).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledOnce();
  expect(session.getSnapshot().state).toBe('anonymous');
  expect(await store.get()).toBeNull();
});

test('a staggered old-token 401 retries with the token refreshed by another request', async () => {
  const refresh = vi.fn(() => 'public-refreshed');
  const session = createSession({ store: createMemoryTokenStore(), refresh });
  await session.authenticate('public-old');
  let finish!: (response: Response) => void;
  const fetch = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(json(denied, 401))
    .mockImplementation(async () => json({ value: 'recovered' }));
  const client = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch });
  const slow = client.GET('/items');
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  const fast = await client.GET('/items');
  expect(fast.response.status).toBe(200);
  finish(json(denied, 401));
  expect((await slow).response.status).toBe(200);
  expect(refresh).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(fetch.mock.calls[3]?.[0].headers.get('Authorization')).toBe('Bearer public-refreshed');
  expect(session.getSnapshot().state).toBe('authenticated');
});

test('an old-token 401 cannot retry as a newly authenticated identity', async () => {
  const refresh = vi.fn(() => 'public-refreshed');
  const session = createSession({ store: createMemoryTokenStore(), refresh });
  await session.authenticate('public-user-a');
  let finish!: (response: Response) => void;
  const fetch = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );
  const client = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch });
  const request = client.GET('/items');
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  await session.authenticate('public-user-b');
  finish(json(denied, 401));
  expect((await request).response.status).toBe(401);
  expect(refresh).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledOnce();
  expect(session.getSnapshot().state).toBe('authenticated');
  expect(await session.getToken()).toBe('public-user-b');
});

test('403 headers fail closed before an unfinished error body is read', async () => {
  const store = createMemoryTokenStore();
  const session = createSession({ store });
  await session.authenticate('public-before-denial');
  const body = unfinished();
  const fetch = vi.fn(async () => body.response);
  const api = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch });
  const request = api.GET('/items');
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  try {
    expect(session.getSnapshot().state).toBe('denied');
    expect(await store.get()).toBeNull();
  } finally {
    body.finish();
    await request;
  }
  expect(session.getSnapshot().failure?.body).toEqual(denied);
});

test('the body of an old denial cannot revoke a newer authenticated session', async () => {
  const store = createMemoryTokenStore();
  const session = createSession({ store });
  await session.authenticate('public-before-denial');
  const body = unfinished();
  const fetch = vi.fn(async () => body.response);
  const api = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch });
  const request = api.GET('/items');
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  await session.authenticate('public-new-identity');
  body.finish();
  await request;
  expect(session.getSnapshot().state).toBe('authenticated');
  expect(await store.get()).toBe('public-new-identity');
  expect(session.getSnapshot().failure).toBeUndefined();
});

test('SSE denial headers close the session immediately and a late error body cannot replace a newer login', async () => {
  const session = createSession({ store: createMemoryTokenStore() });
  await session.authenticate('public-stream-identity');
  const body = unfinished();
  const fetch = vi.fn(async () => body.response);
  const handle = subscribe('https://product.test/watch', { session, fetch, onEvent() {} });
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  try {
    expect(session.getSnapshot().state).toBe('denied');
    expect(handle.state).toBe('closed');
    await session.authenticate('public-new-identity');
  } finally {
    body.finish();
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(session.getSnapshot().state).toBe('authenticated');
  expect(session.getSnapshot().failure).toBeUndefined();
  handle.close();
});

function asyncStore() {
  const memory = createMemoryTokenStore();
  return {
    get: async () => memory.get(),
    set: vi.fn(async (token: string) => memory.set(token)),
    clear: vi.fn(async () => memory.clear()),
  };
}

test.each(['a2', null])('old renewal result %s cannot overwrite or clear a pending sign-in', async (result) => {
  const store = asyncStore();
  let renew!: (value: string | null) => void;
  const renewal = new Promise<string | null>((resolve) => {
    renew = resolve;
  });
  const refresh = vi.fn(() => renewal);
  const session = createSession({ store, refresh });
  await session.authenticate('a');
  const client = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch: async () => json(denied, 401) });
  const request = client.GET('/items');
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  let release!: () => void;
  const write = store.set.getMockImplementation()!;
  store.set.mockImplementationOnce(async (token) => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    await write(token);
  });
  const login = session.authenticate('b');
  await vi.waitFor(() => expect(release).toBeDefined());
  renew(result);
  await new Promise((resolve) => setTimeout(resolve, 0));
  release();
  await Promise.all([request, login]);
  expect(store.set).not.toHaveBeenCalledWith('a2');
  const authorized = new Request('https://product.test');
  await session.authorize(authorized);
  expect(authorized.headers.get('Authorization')).toBe('Bearer b');
  expect(store.clear).not.toHaveBeenCalled();
});

test('a new account renews independently and an older completion cannot detach its refresh', async () => {
  const store = asyncStore();
  const finish: ((token: string) => void)[] = [];
  const refresh = vi.fn(() => new Promise<string>((resolve) => finish.push(resolve)));
  const session = createSession({ store, refresh });
  await session.authenticate('a');
  const old = session.refresh();
  await session.invalidate('anonymous');
  await session.authenticate('b');
  const fetch = vi.fn(async (request: Request) => (request.headers.get('Authorization') === 'Bearer b2' ? json({}) : json(denied, 401)));
  const client = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch });
  const request = client.GET('/items');
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  finish[0]('a2');
  expect(await old).toBe(false);
  expect(refresh).toHaveBeenCalledTimes(2);
  const shared = session.refresh();
  expect(refresh).toHaveBeenCalledTimes(2);
  finish[1]('b2');
  expect(await shared).toBe(true);
  expect((await request).response.status).toBe(200);
  expect(await store.get()).toBe('b2');
  expect(store.clear).toHaveBeenCalledOnce();
  expect(store.set).not.toHaveBeenCalledWith('a2');
  const late = session.refresh();
  await session.invalidate('revoked');
  finish[2]('b3');
  expect(await late).toBe(false);
  expect(session.getSnapshot().state).toBe('revoked');
  expect(await store.get()).toBeNull();
});

test('an invalidation listener can sign in without the previous clear deleting its token', async () => {
  const store = asyncStore();
  const session = createSession({ store });
  await session.authenticate('a');
  let login!: Promise<void>;
  session.subscribe(() => {
    if (session.getSnapshot().state === 'anonymous') login = session.authenticate('b');
  });
  await session.invalidate('anonymous');
  await login;
  expect(await session.getToken()).toBe('b');
});

test('a delayed stream 401 retries with the HTTP renewal and retains its cursor', async () => {
  const refresh = vi.fn(() => 'new');
  const session = createSession({ store: createMemoryTokenStore(), refresh });
  await session.authenticate('old');
  let finish!: (response: Response) => void;
  const handshake = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const stream = vi
    .fn()
    .mockReturnValueOnce(handshake)
    .mockResolvedValue(new Response(new ReadableStream(), { headers: { 'content-type': 'text/event-stream' } }));
  const handle = subscribe('https://product.test/events', { session, lastEventId: '40', fetch: stream, backoff: { initialMs: 0 }, onEvent() {} });
  try {
    await vi.waitFor(() => expect(stream).toHaveBeenCalledOnce());
    const fetch = vi.fn().mockResolvedValueOnce(json(denied, 401)).mockResolvedValue(json({}));
    const client = createProductClient<Paths>({ baseUrl: 'https://product.test', session, fetch });
    expect((await client.GET('/items')).response.status).toBe(200);
    finish(json(denied, 401));
    await vi.waitFor(() => expect(handle.state).toBe('open'));
    expect(stream).toHaveBeenCalledTimes(2);
    const headers = new Headers(stream.mock.calls[1][1].headers);
    expect(headers.get('Authorization')).toBe('Bearer new');
    expect(headers.get('Last-Event-ID')).toBe('40');
    expect(refresh).toHaveBeenCalledOnce();
  } finally {
    handle.close();
  }
});

test('an authorization queued behind another sign-in cannot send a request across identities', async () => {
  const session = createSession({ store: asyncStore() });
  await session.authenticate('a');
  const login = session.authenticate('b');
  const request = new Request('https://product.test');
  await expect(session.authorize(request)).rejects.toThrow('session-inactive');
  await login;
  expect(request.headers.has('Authorization')).toBe(false);
});
