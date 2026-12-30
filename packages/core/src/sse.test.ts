import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest';

import { subscribe } from './sse';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test('a throwing error observer cannot stop reconnect or terminal cleanup', async () => {
  const failure = new Error('observer failed');
  const report = vi.fn();
  const others = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', report);
  onTestFinished(() => {
    process.removeAllListeners('unhandledRejection');
    for (const listener of others) process.on('unhandledRejection', listener);
  });
  const controller = new AbortController();
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(new Response(null, { status: 204 }));
  const handle = subscribe('/events', {
    fetch,
    signal: controller.signal,
    backoff: { initialMs: 10, jitter: 0 },
    onEvent: vi.fn(),
    onError: () => {
      throw failure;
    },
  });
  await vi.advanceTimersByTimeAsync(10);
  expect(handle.state).toBe('failed');
  expect(fetch).toHaveBeenCalledTimes(2);
  vi.useRealTimers();
  await vi.waitFor(() => expect(report).toHaveBeenCalledTimes(2));
  expect(report).toHaveBeenCalledWith(failure, expect.any(Promise));
  controller.abort();
  expect(handle.state).toBe('failed');
});

test('state observer errors reach onError once per throw', async () => {
  const failure = new Error('state observer failed');
  const onError = vi.fn();
  const handle = subscribe('/events', {
    fetch: async () => new Response(null, { status: 204 }),
    onEvent: vi.fn(),
    onError,
    onStateChange: () => {
      throw failure;
    },
  });
  await vi.advanceTimersByTimeAsync(0);
  expect(onError).toHaveBeenCalledWith(failure);
  expect(onError).toHaveBeenCalledTimes(2);
  expect(() => handle.close()).not.toThrow();
  expect(handle.state).toBe('closed');
});

test.each(['retry', 'Retry-After'])('bounds the reconnect timer for %s', async (source) => {
  const timer = vi.spyOn(globalThis, 'setTimeout');
  const handle = subscribe('/events', {
    fetch: async () =>
      source === 'retry'
        ? new Response('retry: 2147483648\n\n', { headers: { 'Content-Type': 'text/event-stream' } })
        : new Response(null, { status: 429, headers: { 'Retry-After': '2147484' } }),
    heartbeatTimeoutMs: 0,
    backoff: { maxMs: 3e9 },
    onEvent: vi.fn(),
  });
  await vi.advanceTimersByTimeAsync(0);
  handle.close();
  expect(timer).toHaveBeenCalledWith(expect.any(Function), 2147483647);
});
