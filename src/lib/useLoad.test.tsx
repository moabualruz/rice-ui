import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { useLoad } from './useLoad';
import { publishLiveMessage, setLiveConnected } from './live';
import { SimilarityNotConfigured } from './api';

// A deferred promise the test resolves by hand.
function later<T>() {
  let resolve!: (v: T) => void;
  const p = new Promise<T>((r) => (resolve = r));
  return { p, resolve };
}

// keep: refetches arriving faster than answers must not starve the view. The live change stream bumps a
// drawer's reload about twice a second on a busy fleet; dropping every answer that a newer request
// overtook left the drawer a skeleton forever (ticket 68, J6 and the Person node page).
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
  const { result, rerender } = renderHook(({ scope, get, rev }) =>
    useLoad(() => get(), [scope, get, rev], true, [scope, get]),
  { initialProps: { scope: 'a', get, rev: 0 } });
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

test('an earlier query retry failure cannot schedule recovery for its replacement', async () => {
  vi.useFakeTimers();
  setLiveConnected(false);
  try {
    let rejectRetry!: (error: Error) => void;
    const retryRead = new Promise<string>((_, reject) => { rejectRetry = reject; });
    const next = later<string>();
    const get = vi.fn().mockResolvedValueOnce('scope a')
      .mockRejectedValueOnce(new Error('request failed: 503')).mockReturnValueOnce(retryRead).mockReturnValueOnce(next.p);
    const { result, rerender } = renderHook(({ scope, rev }) => useLoad(get, [scope, rev], true, [scope]), { initialProps: { scope: 'a', rev: 0 } });
    await act(async () => {});
    rerender({ scope: 'a', rev: 1 });
    await act(async () => {});
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    rerender({ scope: 'b', rev: 1 });
    await act(async () => rejectRetry(new Error('old request failed: 503')));
    expect(result.current.error).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(get).toHaveBeenCalledTimes(4);
  } finally {
    setLiveConnected(false);
    vi.useRealTimers();
  }
});

test('a transient read failure retries with backoff until the automatic snapshot succeeds', async () => {
  setLiveConnected(false);
  vi.useFakeTimers();
  try {
    const load = vi.fn()
      .mockRejectedValueOnce(new Error('frontier request failed: 503'))
      .mockResolvedValueOnce(['fresh']);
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
  } finally {
    vi.useRealTimers();
  }
});

test('a pending retry survives the live stream reconnecting', async () => {
  setLiveConnected(false);
  vi.useFakeTimers();
  try {
    const load = vi.fn()
      .mockRejectedValueOnce(new Error('frontier request failed: 503'))
      .mockResolvedValueOnce(['fresh']);
    const { result } = renderHook(() => useLoad(load, [], true));
    await act(async () => {});
    expect(vi.getTimerCount()).toBe(1);

    act(() => setLiveConnected(true));
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current.data).toEqual(['fresh']);
  } finally {
    setLiveConnected(false);
    vi.useRealTimers();
  }
});

test('a retryable read failure on a healthy stream stays visible without retrying', async () => {
  vi.useFakeTimers();
  setLiveConnected(true);
  try {
    const load = vi.fn().mockRejectedValue(new Error('frontier request failed: 503'));
    const { result } = renderHook(() => useLoad(load, [], true));

    await act(async () => {});
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current.error).toContain('503');
    expect(vi.getTimerCount()).toBe(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(load).toHaveBeenCalledTimes(1);
  } finally {
    setLiveConnected(false);
    vi.useRealTimers();
  }
});

test('an event-invalidated read backs off through transient failures until success on a healthy stream', async () => {
  vi.useFakeTimers();
  setLiveConnected(true);
  try {
    const load = vi.fn()
      .mockResolvedValueOnce(['stale'])
      .mockRejectedValueOnce(new Error('frontier request failed: 503'))
      .mockRejectedValueOnce(new Error('frontier request failed: 503'))
      .mockResolvedValueOnce(['fresh']);
    const { result, rerender } = renderHook(({ rev }) => useLoad(load, [rev], true, []), { initialProps: { rev: 0 } });
    await act(async () => {});
    expect(result.current.data).toEqual(['stale']);

    act(() => publishLiveMessage({
      schemaVersion: 1,
      cursor: 1,
      id: 1,
      ts: '2026-09-27T00:00:00Z',
      kind: 'title_update',
      summary: 'projection invalidated',
    }));
    rerender({ rev: 1 });
    await act(async () => {});
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current.data).toEqual(['stale']);
    expect(result.current.error).toContain('503');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(load).toHaveBeenCalledTimes(3);
    expect(result.current.data).toEqual(['stale']);
    expect(result.current.error).toContain('503');
    await act(async () => { await vi.advanceTimersByTimeAsync(999); });
    expect(load).toHaveBeenCalledTimes(3);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(load).toHaveBeenCalledTimes(4);
    expect(result.current.data).toEqual(['fresh']);
    expect(result.current.error).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(load).toHaveBeenCalledTimes(4);
  } finally {
    setLiveConnected(false);
    vi.useRealTimers();
  }
});

test('an event during an in-flight read permits one retry after a transient failure', async () => {
  vi.useFakeTimers();
  setLiveConnected(true);
  try {
    let rejectFirst!: (error: Error) => void;
    const first = new Promise<string[]>((_, reject) => { rejectFirst = reject; });
    const load = vi.fn().mockReturnValueOnce(first).mockResolvedValueOnce(['fresh']);
    const { result } = renderHook(() => useLoad(load, [], true));
    await act(async () => {});
    expect(load).toHaveBeenCalledTimes(1);

    act(() => publishLiveMessage({
      schemaVersion: 1,
      cursor: 2,
      id: 2,
      ts: '2026-09-27T00:00:00Z',
      kind: 'title_update',
      summary: 'projection invalidated during read',
    }));
    await act(async () => rejectFirst(new Error('frontier request failed: 503')));
    expect(result.current.error).toContain('503');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current.data).toEqual(['fresh']);
    expect(result.current.error).toBeNull();
  } finally {
    setLiveConnected(false);
    vi.useRealTimers();
  }
});

test('events during a failed automatic retry coalesce into one backed-off recovery', async () => {
  vi.useFakeTimers();
  setLiveConnected(true);
  try {
    let rejectRetry!: (error: Error) => void;
    const retryRead = new Promise<string[]>((_, reject) => { rejectRetry = reject; });
    const load = vi.fn()
      .mockResolvedValueOnce(['stale'])
      .mockRejectedValueOnce(new Error('frontier request failed: 503'))
      .mockReturnValueOnce(retryRead)
      .mockResolvedValueOnce(['fresh']);
    const { result, rerender } = renderHook(({ rev }) => useLoad(load, [rev], true, []), { initialProps: { rev: 0 } });
    await act(async () => {});

    act(() => publishLiveMessage({ schemaVersion: 1, cursor: 3, id: 3, ts: '2026-09-27T00:00:00Z', kind: 'title_update', summary: 'projection invalidated' }));
    rerender({ rev: 1 });
    await act(async () => {});
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(load).toHaveBeenCalledTimes(3);

    act(() => {
      publishLiveMessage({ schemaVersion: 1, cursor: 4, id: 4, ts: '2026-09-27T00:00:01Z', kind: 'title_update', summary: 'projection invalidated again' });
      publishLiveMessage({ schemaVersion: 1, cursor: 5, id: 5, ts: '2026-09-27T00:00:02Z', kind: 'title_update', summary: 'projection invalidated again' });
    });
    await act(async () => rejectRetry(new Error('frontier request failed: 503')));
    expect(result.current.error).toContain('503');
    expect(vi.getTimerCount()).toBe(1);

    await act(async () => { await vi.advanceTimersByTimeAsync(999); });
    expect(load).toHaveBeenCalledTimes(3);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(load).toHaveBeenCalledTimes(4);
    expect(result.current.data).toEqual(['fresh']);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(load).toHaveBeenCalledTimes(4);
  } finally {
    setLiveConnected(false);
    vi.useRealTimers();
  }
});

test('unmount during recovery prevents a late failure from scheduling another read', async () => {
  vi.useFakeTimers();
  setLiveConnected(true);
  try {
    let rejectRetry!: (error: Error) => void;
    const retryRead = new Promise<string[]>((_, reject) => { rejectRetry = reject; });
    const load = vi.fn()
      .mockResolvedValueOnce(['stale'])
      .mockRejectedValueOnce(new Error('frontier request failed: 503'))
      .mockReturnValueOnce(retryRead);
    const { rerender, unmount } = renderHook(({ rev }) => useLoad(load, [rev], true, []), { initialProps: { rev: 0 } });
    await act(async () => {});
    act(() => publishLiveMessage({ schemaVersion: 1, cursor: 8, id: 8, ts: '2026-09-27T00:00:00Z', kind: 'title_update', summary: 'projection invalidated' }));
    rerender({ rev: 1 });
    await act(async () => {});
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(load).toHaveBeenCalledTimes(3);
    unmount();
    await act(async () => rejectRetry(new Error('frontier request failed: 503')));
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(load).toHaveBeenCalledTimes(3);
  } finally {
    setLiveConnected(false);
    vi.useRealTimers();
  }
});

test('unmount cancels a scheduled recovery read', async () => {
  vi.useFakeTimers();
  setLiveConnected(false);
  try {
    const load = vi.fn().mockRejectedValue(new Error('frontier request failed: 503'));
    const { unmount } = renderHook(() => useLoad(load, [], true));
    await act(async () => {});
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(load).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

test.each([
  ['forbidden', new Error('frontier request failed: 403')],
  ['aborted', new DOMException('The operation was aborted', 'AbortError')],
])('a %s automatic retry stops recovery and leaves manual retry available', async (_, terminalError) => {
  vi.useFakeTimers();
  setLiveConnected(false);
  try {
    const load = vi.fn()
      .mockRejectedValueOnce(new Error('frontier request failed: 503'))
      .mockRejectedValueOnce(terminalError)
      .mockResolvedValueOnce(['fresh']);
    const { result, rerender } = renderHook(({ rev }) => useLoad(load, [rev], true, []), { initialProps: { rev: 0 } });
    await act(async () => {});
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current.error).toContain(terminalError.message);
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(load).toHaveBeenCalledTimes(2);
    rerender({ rev: 1 });
    await act(async () => {});
    expect(load).toHaveBeenCalledTimes(3);
    expect(result.current.data).toEqual(['fresh']);
    expect(result.current.error).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

test('ongoing transient failures cap recovery backoff at thirty seconds', async () => {
  vi.useFakeTimers();
  setLiveConnected(false);
  try {
    const delays = [500, 1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000];
    const load = vi.fn().mockRejectedValue(new Error('frontier request failed: 503'));
    const { result } = renderHook(() => useLoad(load, [], true));
    await act(async () => {});
    for (const [index, delay] of delays.entries()) {
      await act(async () => { await vi.advanceTimersByTimeAsync(delay - 1); });
      expect(load).toHaveBeenCalledTimes(index + 1);
      expect(vi.getTimerCount()).toBe(1);
      if (index === delays.length - 1) load.mockResolvedValueOnce(['fresh']);
      await act(async () => { await vi.advanceTimersByTimeAsync(1); });
      expect(load).toHaveBeenCalledTimes(index + 2);
    }
    expect(result.current.data).toEqual(['fresh']);
    expect(result.current.error).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(load).toHaveBeenCalledTimes(delays.length + 1);
  } finally {
    vi.useRealTimers();
  }
});

test('a scope change before a fired retry effect keeps the new request retryable', async () => {
  vi.useFakeTimers();
  setLiveConnected(true);
  try {
    const load = vi.fn()
      .mockResolvedValueOnce(['stale'])
      .mockRejectedValueOnce(new Error('frontier request failed: 503'))
      .mockRejectedValueOnce(new Error('frontier request failed: 503'))
      .mockResolvedValueOnce(['fresh']);
    const { result, rerender } = renderHook(({ scope, rev }) => useLoad(load, [scope, rev], true, [scope]), { initialProps: { scope: 'a', rev: 0 } });
    await act(async () => {});

    act(() => publishLiveMessage({ schemaVersion: 1, cursor: 6, id: 6, ts: '2026-09-27T00:00:00Z', kind: 'title_update', summary: 'scope invalidated' }));
    rerender({ scope: 'a', rev: 1 });
    await act(async () => {});
    expect(load).toHaveBeenCalledTimes(2);

    await act(async () => {
      publishLiveMessage({ schemaVersion: 1, cursor: 7, id: 7, ts: '2026-09-27T00:00:01Z', kind: 'title_update', summary: 'new scope invalidated' });
      await vi.advanceTimersByTimeAsync(500);
      rerender({ scope: 'b', rev: 2 });
    });
    expect(load).toHaveBeenCalledTimes(3);
    expect(result.current.error).toContain('503');
    expect(result.current.data).toBeNull();

    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(load).toHaveBeenCalledTimes(4);
    expect(result.current.data).toEqual(['fresh']);
  } finally {
    setLiveConnected(false);
    vi.useRealTimers();
  }
});

test('an intentionally unavailable optional read does not retry', async () => {
  vi.useFakeTimers();
  try {
    const load = vi.fn().mockRejectedValue(new SimilarityNotConfigured());
    const { result } = renderHook(() => useLoad(load, [], true));

    await act(async () => {});
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current.error).toContain('503');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(load).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

test('backend-pushed field changes update loaded records before snapshot reconciliation', async () => {
  const { result } = renderHook(({ rev }) => useLoad(async () => ({
    item: { id: 'iss/1', title: 'Old title', status: 'open' },
    related: [{ item: { id: 'iss/2', title: 'Related old title', status: 'open' } }],
  }), [rev], true, []), { initialProps: { rev: 0 } });
  await act(async () => {});

  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 9,
    id: 9,
    ts: '2026-09-26T00:00:00Z',
    kind: 'forge-upsert',
    summary: 'issue updated',
    changes: {
      'iss/1': { title: { old: 'Old title', new: 'New title' }, status: { old: 'open', new: 'resolved' } },
      'iss/2': { title: { old: 'Related old title', new: 'Related new title' } },
    },
  }));

  expect(result.current.data).toEqual({
    item: { id: 'iss/1', title: 'New title', status: 'resolved' },
    related: [{ item: { id: 'iss/2', title: 'Related new title', status: 'open' } }],
  });
});

test('machine-health events patch FleetHealth rows without refetching or losing device IO', async () => {
  const load = vi.fn(async () => ({
    machines: [{
      machine: { id: 'agent:mkh-pc', title: 'mkh-pc', status: 'up' },
      health: { cpu: 0.5, mem: 0.4, io: 0.2, 'io:/dev/sda': 0.8 },
      healthObservedAt: { cpu: '2026-09-26T10:00:00Z', mem: '2026-09-26T10:00:00Z' },
    }],
  }));
  const { result } = renderHook(() => useLoad(load, [], true));
  await act(async () => {});

  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 12,
    id: 12,
    ts: '2026-09-26T10:01:00Z',
    kind: 'machine_health',
    summary: 'machine health changed',
    changes: {
      'agent:mkh-pc': {
        'health.cpu': { old: 0.5, new: 0.75 },
        'health.mem': { old: 0.4, new: null },
        'health.disk': { old: null, new: 0.3 },
        'health.io': { old: 0.2, new: 0.25 },
        'healthObservedAt.cpu': { old: '2026-09-26T10:00:00Z', new: '2026-09-26T10:01:00Z' },
        status: { old: 'up', new: 'down' },
        title: { old: 'mkh-pc', new: 'mkh-pc-renamed' },
      },
    },
  }));

  expect(result.current.data?.machines[0]).toEqual({
    machine: { id: 'agent:mkh-pc', title: 'mkh-pc-renamed', status: 'down' },
    health: { cpu: 0.75, disk: 0.3, io: 0.25, 'io:/dev/sda': 0.8 },
    healthObservedAt: { cpu: '2026-09-26T10:01:00Z', mem: '2026-09-26T10:00:00Z' },
  });
  expect(load).toHaveBeenCalledTimes(1);
});

test('SLO error-budget events patch an already-loaded dashboard budget without refetching', async () => {
  const load = vi.fn(async () => ({
    errorBudgets: [
      { slo: 'api-availability', target: 'release:api', remaining: 0.8, observedAt: '2026-09-26T10:00:00Z', sampleTimeStatus: 'valid' },
      { slo: 'worker-latency', target: 'release:worker', remaining: 0.6, observedAt: '2026-09-26T10:00:00Z', sampleTimeStatus: 'valid' },
    ],
  }));
  const { result } = renderHook(() => useLoad(load, [], true));
  await act(async () => {});

  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 14,
    id: 14,
    ts: '2026-09-26T10:01:00Z',
    kind: 'slo_error_budget',
    summary: 'SLO error budget updated',
    nodes: ['release:api'],
    changes: {
      'release:api': {
        'health.errorBudget': { old: 0.8, new: 0.42 },
        'healthObservedAt.errorBudget': { old: '2026-09-26T10:00:00Z', new: '2026-09-26T10:01:00Z' },
      },
    },
  }));

  expect(result.current.data).toEqual({
    errorBudgets: [
      { slo: 'api-availability', target: 'release:api', remaining: 0.42, observedAt: '2026-09-26T10:01:00Z', sampleTimeStatus: 'valid' },
      { slo: 'worker-latency', target: 'release:worker', remaining: 0.6, observedAt: '2026-09-26T10:00:00Z', sampleTimeStatus: 'valid' },
    ],
  });

  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 15,
    id: 15,
    ts: '2026-09-26T10:02:00Z',
    kind: 'slo_error_budget',
    summary: 'SLO sample timestamp invalidated',
    nodes: ['release:api'],
    changes: {
      'release:api': {
        'health.errorBudget': { old: 0.42, new: 0.42 },
        'healthObservedAt.errorBudget': { old: '2026-09-26T10:01:00Z', new: 'not-a-date' },
      },
    },
  }));
  expect(result.current.data).toEqual({
    errorBudgets: [
      { slo: 'api-availability', target: 'release:api', remaining: 0.42, observedAt: undefined, sampleTimeStatus: 'invalid' },
      { slo: 'worker-latency', target: 'release:worker', remaining: 0.6, observedAt: '2026-09-26T10:00:00Z', sampleTimeStatus: 'valid' },
    ],
  });

  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 16,
    id: 16,
    ts: '2026-09-26T10:03:00Z',
    kind: 'slo_error_budget',
    summary: 'SLO error budget cleared',
    nodes: ['release:api'],
    changes: {
      'release:api': {
        'health.errorBudget': { old: 0.42, new: null },
        'healthObservedAt.errorBudget': { old: 'not-a-date', new: null },
      },
    },
  }));

  expect(result.current.data).toEqual({
    errorBudgets: [{ slo: 'worker-latency', target: 'release:worker', remaining: 0.6, observedAt: '2026-09-26T10:00:00Z', sampleTimeStatus: 'valid' }],
  });
  expect(load).toHaveBeenCalledTimes(1);
});

test('an in-flight snapshot applies a newer pushed field delta before display', async () => {
  const first = later<{ id: string; status: string }>();
  const second = later<{ id: string; status: string }>();
  let request = 0;
  const { result, rerender } = renderHook(({ rev }) => useLoad(() => [first, second][request++].p, [rev], true, []), { initialProps: { rev: 0 } });

  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 10,
    id: 10,
    ts: '2026-09-26T00:00:00Z',
    kind: 'set-status',
    summary: 'status changed',
    changes: { 'iss/1': { status: { old: 'open', new: 'resolved' } } },
  }));
  await act(async () => first.resolve({ id: 'iss/1', status: 'open' }));
  expect(result.current.data).toEqual({ id: 'iss/1', status: 'resolved' });

  rerender({ rev: 1 });
  await act(async () => second.resolve({ id: 'iss/1', status: 'resolved' }));
  expect(result.current.data).toEqual({ id: 'iss/1', status: 'resolved' });
});

test('an overflowing machine-health burst reconciles the in-flight snapshot automatically', async () => {
  const first = later<{ id: string; health: { cpu: number } }>();
  const recovery = later<{ id: string; health: { cpu: number } }>();
  let calls = 0;
  const { result } = renderHook(() => useLoad(() => [first, recovery][calls++].p, [], true));

  act(() => {
    for (let i = 0; i < 257; i++) {
      publishLiveMessage({
        schemaVersion: 1,
        cursor: i + 1,
        id: i + 1,
        ts: '2026-09-26T00:00:00Z',
        kind: 'machine_health',
        summary: 'machine health changed',
        changes: { 'agent:1': { 'health.cpu': { old: i, new: i + 1 } } },
      });
    }
  });

  await act(async () => first.resolve({ id: 'agent:1', health: { cpu: 0 } }));
  expect(calls).toBe(2);
  await act(async () => recovery.resolve({ id: 'agent:1', health: { cpu: 257 } }));
  expect(result.current.data).toEqual({ id: 'agent:1', health: { cpu: 257 } });
});

test('an unrelated event does not cancel an in-flight snapshot', async () => {
  const first = later<{ id: string; title: string }>();
  const second = later<{ id: string; title: string }>();
  let request = 0;
  const { result, rerender } = renderHook(({ rev }) => useLoad(() => [first, second][request++].p, [rev], true, []), { initialProps: { rev: 0 } });

  await act(async () => first.resolve({ id: 'iss/1', title: 'current' }));
  rerender({ rev: 1 });
  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 11,
    id: 11,
    ts: '2026-09-26T00:00:00Z',
    kind: 'forge-upsert',
    summary: 'another issue updated',
  }));
  await act(async () => second.resolve({ id: 'iss/1', title: 'latest snapshot' }));

  expect(result.current.data).toEqual({ id: 'iss/1', title: 'latest snapshot' });
});
