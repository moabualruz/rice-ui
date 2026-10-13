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
