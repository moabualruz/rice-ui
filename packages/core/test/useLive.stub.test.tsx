import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { createProductClient, unwrap } from '../src/client';
import { createMemoryTokenStore, createSession } from '../src/session';
import { type Activity, useLive } from '../src/useLive';
import type { paths } from './fixtures/items.paths';
import { type StubServer, startStub } from './stub-server';

let stub: StubServer;
beforeAll(async () => {
  stub = await startStub();
});
afterAll(() => stub.stop());
beforeEach(() => stub.reset());
afterEach(async () => {
  cleanup();
  await vi.waitFor(() => expect(stub.sseClientCount).toBe(0), { timeout: 2000, interval: 5 });
});

const client = () => createProductClient<paths>({ baseUrl: stub.url });
const load = () => client().GET('/api/v1/items').then(unwrap);
const watch = () => `${stub.url}/api/v1/events`;
const until = (check: () => boolean, ms = 3000) => waitFor(() => expect(check()).toBe(true), { timeout: ms, interval: 5 });
const stream = { backoff: { initialMs: 10, maxMs: 40, jitter: 0 } };

function manualActivity(): Activity & { set(value: boolean): void } {
  let value = true;
  const listeners = new Set<() => void>();
  return {
    isActive: () => value,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(next) {
      value = next;
      for (const listener of listeners) listener();
    },
  };
}

test('an event refetches the query, the old data stays until the new arrives, and stale clears while the stream is open', async () => {
  const { result, unmount } = renderHook(() => useLive(load, [], { url: watch(), stream }));
  await until(() => result.current.data !== null && result.current.state === 'open' && stub.count('/api/v1/items') >= 2);
  expect(result.current.stale).toBe(false);
  expect(result.current.mode).toBe('stream');
  const before = stub.count('/api/v1/items');
  stub.publish('items.changed', '{}');
  await until(() => stub.count('/api/v1/items') === before + 1);
  expect(result.current.data?.items).toHaveLength(1);
  unmount();
});

test('a burst of events collapses into at most one refetch in flight, plus one more for what arrived meanwhile', async () => {
  let inflight = 0;
  let maxInflight = 0;
  let calls = 0;
  const slow = async () => {
    calls++;
    inflight++;
    maxInflight = Math.max(maxInflight, inflight);
    await new Promise((resolve) => setTimeout(resolve, 40));
    inflight--;
    return { n: calls };
  };
  const { result, unmount } = renderHook(() => useLive(slow, [], { url: watch(), stream }));
  await until(() => result.current.state === 'open' && result.current.data !== null);
  const callsBefore = calls;
  for (let i = 0; i < 50; i++) stub.publish('tick', String(i));
  await until(() => calls > callsBefore);
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(maxInflight).toBe(1);
  expect(calls - callsBefore).toBeLessThanOrEqual(3);
  expect(inflight).toBe(0);
  unmount();
});

test('isRelevant filters events', async () => {
  const { result, unmount } = renderHook(() => useLive(load, [], { url: watch(), stream, isRelevant: (event) => event.event === 'items.changed' }));
  await until(() => result.current.state === 'open' && result.current.data !== null && stub.count('/api/v1/items') >= 2);
  const before = stub.count('/api/v1/items');
  stub.publish('noise', '{}');
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(stub.count('/api/v1/items')).toBe(before);
  stub.publish('items.changed', '{}');
  await until(() => stub.count('/api/v1/items') === before + 1);
  unmount();
});

test('stale: true while the stream is down or after a failed refetch, false again when it recovers; data stays on screen', async () => {
  const { result, unmount } = renderHook(() => useLive(load, [], { url: watch(), stream, isRetryable: () => false }));
  await until(() => result.current.state === 'open' && result.current.data !== null && stub.count('/api/v1/items') >= 2);
  expect(result.current.stale).toBe(false);
  const port = Number(new URL(stub.url).port);
  const readsBeforeReopen = stub.count('/api/v1/items');
  await stub.stop();
  try {
    await until(() => result.current.stale);
    expect(result.current.data?.items).toHaveLength(1);
  } finally {
    await stub.start(port);
  }
  // Reopening refetches. Arm the failure only after that refetch reached the server: armed earlier, the refetch takes the
  // 500 and the tick's queued refetch then succeeds at once, so the failure is on screen too briefly to observe.
  await until(() => result.current.state === 'open' && !result.current.stale && stub.count('/api/v1/items') > readsBeforeReopen);

  stub.failNext('/api/v1/items', 500);
  stub.publish('tick', '1');
  await until(() => result.current.loadError?.status === 500);
  expect(result.current.stale).toBe(true);
  expect(result.current.data?.items).toHaveLength(1);
  act(() => result.current.refresh());
  await until(() => result.current.loadError === null && !result.current.stale);
  unmount();
});

test('inactive: no stream, data is stale; active again reconnects with Last-Event-ID and refetches at once', async () => {
  const activity = manualActivity();
  const { result, unmount } = renderHook(() => useLive(load, [], { url: watch(), stream, activity }));
  await until(() => result.current.state === 'open' && result.current.data !== null && stub.count('/api/v1/items') >= 2);
  const initialReads = stub.count('/api/v1/items');
  stub.publish('tick', '1');
  await until(() => stub.count('/api/v1/items') === initialReads + 1);
  act(() => activity.set(false));
  await until(() => stub.sseClientCount === 0);
  expect(result.current.mode).toBe('paused');
  expect(result.current.stale).toBe(true);
  const itemsBefore = stub.count('/api/v1/items');
  stub.publish('tick', '2');
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(stub.count('/api/v1/items')).toBe(itemsBefore);
  act(() => activity.set(true));
  await until(() => stub.sseClientCount === 1);
  expect(stub.requests.filter((r) => r.path === '/api/v1/events').at(-1)?.headers['last-event-id']).toBe('1');
  await until(() => stub.count('/api/v1/items') > itemsBefore);
  await until(() => !result.current.stale);
  unmount();
});

test('when the platform cannot stream the hook polls instead, and says so', async () => {
  const noStream = async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'text/event-stream' }), body: null }) as unknown as Response;
  const { result, unmount } = renderHook(() => useLive(load, [], { url: watch(), stream: { fetch: noStream }, pollIntervalMs: 40 }));
  await until(() => result.current.mode === 'poll');
  expect(result.current.state).toBe('polling');
  const before = stub.count('/api/v1/items');
  await until(() => stub.count('/api/v1/items') >= before + 2);
  expect(result.current.stale).toBe(false);
  unmount();
});

test('polling "never" reports the failure; "always" never opens a stream', async () => {
  const noStream = async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'text/event-stream' }), body: null }) as unknown as Response;
  const never = renderHook(() => useLive(load, [], { url: watch(), stream: { fetch: noStream }, polling: 'never' }));
  await until(() => never.result.current.failure?.reason === 'unsupported');
  expect(never.result.current.mode).toBe('stream');
  expect(never.result.current.state).toBe('failed');
  never.unmount();

  const always = renderHook(() => useLive(load, [], { url: watch(), polling: 'always', pollIntervalMs: 40 }));
  await until(() => always.result.current.data !== null);
  expect(always.result.current.mode).toBe('poll');
  await until(() => stub.count('/api/v1/items') >= 3);
  expect(stub.count('/api/v1/events')).toBe(0);
  always.unmount();
});

test.each([401, 403])('a real HTTP %i closes a shared session stream and makes the retained 200 stale', async (status) => {
  const store = createMemoryTokenStore();
  const session = createSession({ store });
  await session.authenticate('good-token');
  const api = createProductClient<paths>({ baseUrl: stub.url, session });
  const get = () => api.GET('/api/v1/items').then(unwrap);
  const live = renderHook(() => useLive(get, [], { session, url: watch(), stream }));
  await until(() => live.result.current.data !== null && live.result.current.state === 'open' && stub.count('/api/v1/items') >= 2);
  expect(live.result.current.stale).toBe(false);
  stub.failNext('/api/v1/items', status);
  act(() => live.result.current.refresh());
  await until(() => live.result.current.loadError?.status === status && stub.sseClientCount === 0);
  expect(live.result.current.data?.items).toHaveLength(1);
  expect(live.result.current.stale).toBe(true);
  expect(live.result.current.mode).toBe('paused');
  expect(await store.get()).toBeNull();
  expect(session.getSnapshot().failure?.body).toMatchObject({ status, code: status === 401 ? 'unauthenticated' : 'permission-denied' });
  const before = stub.count('/api/v1/items');
  act(() => live.result.current.refresh());
  expect(stub.count('/api/v1/items')).toBe(before);
  live.unmount();
});

test('a stream-side 403 invalidates the session, including when no API request is failing', async () => {
  const store = createMemoryTokenStore();
  const session = createSession({ store });
  await session.authenticate('good-token');
  const api = createProductClient<paths>({ baseUrl: stub.url, session });
  const live = renderHook(() => useLive(() => api.GET('/api/v1/items').then(unwrap), [], { session, url: watch(), stream }));
  await until(() => live.result.current.data !== null && live.result.current.state === 'open' && stub.count('/api/v1/items') >= 2);
  stub.failNext('/api/v1/events', 403);
  stub.dropSse();
  await until(() => live.result.current.loadError?.status === 403);
  expect(live.result.current.stale).toBe(true);
  expect(session.getSnapshot().state).toBe('denied');
  expect(await store.get()).toBeNull();
  live.unmount();
});

test('a 401 on the stream is reported as a failure and not retried; no url means plain keep-alive loading', async () => {
  stub.sseRequireToken = true;
  const denied = renderHook(() => useLive(load, [], { url: watch(), stream }));
  // The failure and the first load race, so wait for both (the load answered after the 401 on a loaded host).
  await until(() => denied.result.current.failure?.reason === 'unauthorized' && denied.result.current.data !== null);
  expect(stub.count('/api/v1/events')).toBe(1);
  expect(denied.result.current.stale).toBe(true);
  denied.unmount();

  const idle = renderHook(() => useLive(load, []));
  await until(() => idle.result.current.data !== null);
  expect(idle.result.current.mode).toBe('idle');
  expect(idle.result.current.stale).toBe(false);
  act(() => idle.result.current.refresh());
  await until(() => stub.count('/api/v1/items') >= 2);
  idle.unmount();
});
