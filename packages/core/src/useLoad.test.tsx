import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { ApiError } from './client';
import { isRetryableLoadError, useLoad } from './useLoad';

afterEach(() => vi.useRealTimers());

// A deferred promise the test resolves by hand.
function later<T>() {
  let resolve!: (v: T) => void;
  const p = new Promise<T>((r) => (resolve = r));
  return { p, resolve };
}

// keep: refetches arriving faster than answers must not starve the view. A live change stream can bump a
// drawer's reload about twice a second; dropping every answer that a newer request overtook left the
// drawer a skeleton forever.
test('with keep, an overtaken answer still fills an empty view, and never replaces a newer one', async () => {
  const calls = [later<string>(), later<string>(), later<string>()];
  let n = 0;
  const { result, rerender } = renderHook(({ rev }) => useLoad(() => calls[n++].p, [rev], true, []), { initialProps: { rev: 0 } });
  rerender({ rev: 1 });
  rerender({ rev: 2 });
  expect(n).toBe(3);
  await act(async () => calls[0].resolve('first'));
  expect(result.current.data).toBe('first');
  await act(async () => calls[2].resolve('third'));
  expect(result.current.data).toBe('third');
  await act(async () => calls[1].resolve('second'));
  expect(result.current.data).toBe('third');
});

test('without keep, only the latest answer is shown', async () => {
  const calls = [later<string>(), later<string>()];
  let n = 0;
  const { result, rerender } = renderHook(({ id }) => useLoad(() => calls[n++].p, [id]), { initialProps: { id: 'a' } });
  rerender({ id: 'b' });
  await act(async () => calls[0].resolve('for a'));
  expect(result.current.data).toBeNull();
  await act(async () => calls[1].resolve('for b'));
  expect(result.current.data).toBe('for b');
});

test.each(['scope', 'provider'])('keep rejects an overtaken answer from an earlier query %s', async (identity) => {
  const calls = [later<string>(), later<string>(), later<string>()];
  let n = 0;
  const get = vi.fn(() => calls[n++].p);
  const replacement = vi.fn(() => calls[2].p);
  const { result, rerender } = renderHook(({ scope, get, rev }) => useLoad(() => get(), [scope, get, rev], true, [scope, get]), {
    initialProps: { scope: 'a', get, rev: 0 },
  });
  await act(async () => calls[0].resolve('a shown'));
  rerender({ scope: 'a', get, rev: 1 });
  rerender({ scope: identity === 'scope' ? 'b' : 'a', get: identity === 'provider' ? replacement : get, rev: 1 });
  await act(async () => calls[1].resolve('a delayed retry'));
  expect(result.current.data).toBeNull();
  await act(async () => calls[2].resolve('new query'));
  expect(result.current.data).toBe('new query');
});

test('query replacement clears retained data while a new query is loading', async () => {
  const next = later<string>();
  const get = vi.fn().mockResolvedValueOnce('old scope').mockReturnValueOnce(next.p);
  const { result, rerender } = renderHook(({ scope }) => useLoad(get, [scope], true), { initialProps: { scope: 'a' } });
  await act(async () => {});
  expect(result.current.data).toBe('old scope');
  rerender({ scope: 'b' });
  expect(result.current.data).toBeNull();
});

test('load returning undefined skips the fetch', async () => {
  const { result } = renderHook(() => useLoad<string>(() => undefined, []));
  await act(async () => {});
  expect(result.current).toEqual({ data: null, error: null, loadError: null });
});

test('a failure that is not retryable stays in error and is not retried', async () => {
  vi.useFakeTimers();
  const load = vi.fn().mockRejectedValue(new ApiError(403));
  const { result } = renderHook(() => useLoad(load, [], true));
  await act(async () => {});
  expect(result.current.error).toContain('403');
  expect(vi.getTimerCount()).toBe(0);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60_000);
  });
  expect(load).toHaveBeenCalledTimes(1);
});

test('a transient failure retries with backoff until it succeeds', async () => {
  vi.useFakeTimers();
  const load = vi.fn().mockRejectedValueOnce(new ApiError(503)).mockResolvedValueOnce(['fresh']);
  const { result } = renderHook(() => useLoad(load, [], true));

  await act(async () => {});
  expect(load).toHaveBeenCalledTimes(1);
  expect(result.current.error).toContain('503');

  await act(async () => {
    await vi.advanceTimersByTimeAsync(499);
  });
  expect(load).toHaveBeenCalledTimes(1);

  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  expect(load).toHaveBeenCalledTimes(2);
  expect(result.current.data).toEqual(['fresh']);
  expect(result.current.error).toBeNull();
});

test('ongoing transient failures double the delay up to the cap, then recovery resets it', async () => {
  vi.useFakeTimers();
  const delays = [500, 1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000];
  const load = vi.fn().mockRejectedValue(new ApiError(503));
  const { result } = renderHook(() => useLoad(load, [], true));
  await act(async () => {});
  for (const [index, delay] of delays.entries()) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(delay - 1);
    });
    expect(load).toHaveBeenCalledTimes(index + 1);
    expect(vi.getTimerCount()).toBe(1);
    if (index === delays.length - 1) load.mockResolvedValueOnce(['fresh']);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(load).toHaveBeenCalledTimes(index + 2);
  }
  expect(result.current.data).toEqual(['fresh']);
  expect(result.current.error).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

test('unmount cancels a scheduled retry, and a late failure after unmount schedules nothing', async () => {
  vi.useFakeTimers();
  let rejectLate!: (error: Error) => void;
  const late = new Promise<string>((_, reject) => (rejectLate = reject));
  const load = vi.fn().mockRejectedValueOnce(new ApiError(503)).mockReturnValueOnce(late);
  const { unmount } = renderHook(() => useLoad(load, [], true));
  await act(async () => {});
  expect(vi.getTimerCount()).toBe(1);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  expect(load).toHaveBeenCalledTimes(2);
  unmount();
  await act(async () => rejectLate(new ApiError(503)));
  expect(vi.getTimerCount()).toBe(0);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60_000);
  });
  expect(load).toHaveBeenCalledTimes(2);
});

test('a scope change before a retry fires drops the old retry and loads the new scope', async () => {
  vi.useFakeTimers();
  const load = vi.fn().mockRejectedValueOnce(new ApiError(503)).mockResolvedValueOnce(['b data']);
  const { result, rerender } = renderHook(({ scope }) => useLoad(load, [scope]), { initialProps: { scope: 'a' } });
  await act(async () => {});
  expect(vi.getTimerCount()).toBe(1);
  rerender({ scope: 'b' });
  await act(async () => {});
  expect(result.current.data).toEqual(['b data']);
  expect(vi.getTimerCount()).toBe(0);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60_000);
  });
  expect(load).toHaveBeenCalledTimes(2);
});

test('a product decides what is retryable and tunes the delays', async () => {
  vi.useFakeTimers();
  const load = vi.fn().mockRejectedValueOnce(new Error('queue busy')).mockResolvedValueOnce('ok');
  const { result } = renderHook(() => useLoad(load, [], false, [], { isRetryable: (e) => String(e).includes('busy'), firstRetryDelayMs: 50, maxRetryDelayMs: 100 }));
  await act(async () => {});
  expect(result.current.error).toContain('busy');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50);
  });
  expect(result.current.data).toBe('ok');
});

test('the default rule retries network failures and 408, 429 and 5xx, never other errors', () => {
  expect(isRetryableLoadError(new TypeError('fetch failed'))).toBe(true);
  for (const status of [408, 429, 500, 503]) expect(isRetryableLoadError(new ApiError(status)), String(status)).toBe(true);
  for (const status of [400, 401, 403, 404]) expect(isRetryableLoadError(new ApiError(status)), String(status)).toBe(false);
  expect(isRetryableLoadError(new Error('plain'))).toBe(false);
  // expo/fetch: a lost network is a plain Error with this prefix, and so is a request that was stopped.
  expect(isRetryableLoadError(new Error('fetch failed: The Internet connection appears to be offline.'))).toBe(true);
  expect(isRetryableLoadError(new Error('fetch failed: The operation was aborted.'))).toBe(false);
  expect(isRetryableLoadError(new Error('fetch failed: Canceled'))).toBe(false);
  expect(isRetryableLoadError(new ApiError(400, undefined, 'fetch failed: upstream'))).toBe(false);
  expect(isRetryableLoadError('503')).toBe(false);
  expect(isRetryableLoadError(Object.assign(new ApiError(503), { retryable: false }))).toBe(false);
  expect(isRetryableLoadError(new DOMException('The operation was aborted', 'AbortError'))).toBe(false);
});

test('loadError keeps an api/v1 failure as data: code, class, correlation id and the retry decision', async () => {
  vi.useFakeTimers();
  const body = { class: 'rate-limited', code: 'quota-exceeded', message: 'Too many requests.', correlationId: 'corr-01HZX7', retry: { retryable: true, afterSeconds: 5 } };
  const load = vi.fn().mockRejectedValueOnce(new ApiError(429, body)).mockResolvedValueOnce('ok');
  const { result } = renderHook(() => useLoad(load, []));
  await act(async () => {});
  expect(result.current.error).toContain('Too many requests.');
  expect(result.current.loadError).toMatchObject({
    message: 'Too many requests.',
    status: 429,
    class: 'rate-limited',
    code: 'quota-exceeded',
    correlationId: 'corr-01HZX7',
    retryable: true,
    retryAfterMs: 5000,
  });
  expect(result.current.loadError?.details?.retry).toEqual({ retryable: true, afterSeconds: 5 });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(result.current.data).toBe('ok');
  expect(result.current.loadError).toBeNull();
});

test('loadError of a failure that stays says retryable false; a plain error has the message only', async () => {
  const denied = { class: 'denied', code: 'scope-missing', message: 'The caller lacks a required scope.', correlationId: 'corr-01HZX3', requiredScopes: ['review:report:write'] };
  const { result } = renderHook(() => useLoad(() => Promise.reject(new ApiError(403, denied)), []));
  await act(async () => {});
  expect(result.current.loadError).toMatchObject({ status: 403, class: 'denied', code: 'scope-missing', correlationId: 'corr-01HZX3', retryable: false });
  expect(result.current.loadError?.details?.requiredScopes).toEqual(['review:report:write']);

  const plain = renderHook(() => useLoad(() => Promise.reject(new Error('boom')), []));
  await act(async () => {});
  expect(plain.result.current.loadError).toEqual({ message: 'boom', retryable: false });
  const text = renderHook(() => useLoad(() => Promise.reject('just text'), []));
  await act(async () => {});
  expect(text.result.current.loadError).toEqual({ message: 'just text', retryable: false });
});

test('the contract retry word beats the status in both directions', () => {
  const stopped = new ApiError(503, { class: 'unavailable-backend', code: 'store-unreachable', message: 'm', correlationId: 'c', retry: { retryable: false } });
  const go = new ApiError(409, { class: 'conflict', code: 'busy', message: 'm', correlationId: 'c', retry: { retryable: true } });
  expect(isRetryableLoadError(stopped)).toBe(false);
  expect(isRetryableLoadError(go)).toBe(true);
});
