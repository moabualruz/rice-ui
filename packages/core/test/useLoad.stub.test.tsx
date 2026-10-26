import { act, renderHook, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { createProductClient, unwrap } from '../src/client';
import { useLoad } from '../src/useLoad';
import type { paths } from './fixtures/items.paths';
import { type StubServer, startStub } from './stub-server';

let stub: StubServer;
beforeAll(async () => {
  stub = await startStub();
});
afterAll(() => stub.stop());
beforeEach(() => {
  stub.reset();
  stub.retryAfterSeconds = 1;
});
afterEach(() => vi.useRealTimers());

const items = () => createProductClient<paths>({ baseUrl: stub.url }).GET('/api/v1/items').then(unwrap);

test.each([408, 429, 500, 503])('useLoad retries a %i from the stub with backoff and then shows the data', async (status) => {
  stub.failNext('/api/v1/items', status);
  stub.retryAfterSeconds = undefined;
  const { result } = renderHook(() => useLoad(items, [], false, [], { firstRetryDelayMs: 5 }));
  await waitFor(() => expect(result.current.data?.items[0].name).toBe('alpha'));
  expect(stub.count('/api/v1/items')).toBe(2);
});

test.each([401, 403, 404, 422])('useLoad does not retry a %i', async (status) => {
  stub.failNext('/api/v1/items', status);
  const { result } = renderHook(() => useLoad(items, [], false, [], { firstRetryDelayMs: 5 }));
  await waitFor(() => expect(result.current.error).toContain('ApiError'));
  await new Promise((resolve) => setTimeout(resolve, 60));
  expect(stub.count('/api/v1/items')).toBe(1);
  expect(result.current.data).toBeNull();
});

test('a network failure (the server is down) is retried until the server returns', async () => {
  const down = await startStub();
  const port = Number(new URL(down.url).port);
  await down.stop();
  const client = createProductClient<paths>({ baseUrl: `http://127.0.0.1:${port}` });
  const { result, unmount } = renderHook(() => useLoad(() => client.GET('/api/v1/items').then(unwrap), [], false, [], { firstRetryDelayMs: 20 }));
  try {
    // Await the observed network failure, not a 60 ms scheduling assumption on a shared runner.
    await waitFor(() => expect(result.current.error).toContain('TypeError'), { timeout: 3000 });
    await down.start(port);
    await waitFor(() => expect(result.current.data?.items).toHaveLength(1), { timeout: 3000 });
  } finally {
    unmount();
    await down.stop();
  }
});

// Decision: Retry-After is honored. A 429 or 503 that says when to come back delays the retry by at least
// that long (capped at maxRetryDelayMs), so a rate limit is not hammered by the 500 ms first backoff step.
test('the Retry-After of a 429 delays the retry; the retry then succeeds', async () => {
  stub.failNext('/api/v1/items', 429);
  const timers = vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const { result } = renderHook(() => useLoad(items, [], false, [], { firstRetryDelayMs: 10 }));
  await vi.waitFor(() => expect(result.current.error).toContain('ApiError'), { timeout: 3000, interval: 10 });
  expect(stub.count('/api/v1/items')).toBe(1);
  await act(async () => {
    await timers.advanceTimersByTimeAsync(990);
  });
  expect(stub.count('/api/v1/items')).toBe(1);
  await act(async () => {
    await timers.advanceTimersByTimeAsync(20);
  });
  await vi.waitFor(() => expect(result.current.data?.items).toHaveLength(1), { timeout: 3000, interval: 10 });
  expect(stub.count('/api/v1/items')).toBe(2);
});

test('a Retry-After above the cap is capped at maxRetryDelayMs', async () => {
  stub.retryAfterSeconds = 3600;
  stub.failNext('/api/v1/items', 429);
  const timers = vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const { result } = renderHook(() => useLoad(items, [], false, [], { firstRetryDelayMs: 10, maxRetryDelayMs: 200 }));
  await vi.waitFor(() => expect(result.current.error).toContain('ApiError'), { timeout: 3000, interval: 10 });
  await act(async () => {
    await timers.advanceTimersByTimeAsync(210);
  });
  await vi.waitFor(() => expect(result.current.data?.items).toHaveLength(1), { timeout: 3000, interval: 10 });
});

test('loadError carries the profile problem code and correlation id of a real failed request', async () => {
  stub.failNext('/api/v1/items', 403);
  const { result } = renderHook(() => useLoad(items, [], false, [], { firstRetryDelayMs: 5 }));
  await waitFor(() => expect(result.current.loadError).not.toBeNull());
  expect(result.current.loadError).toMatchObject({ status: 403, retryable: false, code: 'permission-denied', problem: { status: 403, code: 'permission-denied' } });
  expect(result.current.loadError?.correlationId).toMatch(/^req-/);
});
