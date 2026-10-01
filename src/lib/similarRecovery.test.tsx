import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { getSimilar, SimilarityNotConfigured } from './api';
import { useLoad } from './useLoad';
import { publishLiveMessage, setLiveConnected } from './live';

afterEach(() => { setLiveConnected(false); vi.useRealTimers(); vi.unstubAllGlobals(); });

function fixture(failure: () => Response, failedThrough = 2) {
  vi.useFakeTimers();
  setLiveConnected(true);
  let requests = 0;
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://localhost');
    if (url.pathname !== '/api/similar') throw new Error('fixture refuses unexpected request');
    requests++;
    if (requests >= 2 && requests <= failedThrough) return failure();
    return new Response(JSON.stringify({ items: [{ item: { id: 'iss/1', kind: 'Issue', title: requests === 1 ? 'initial' : 'recovered', status: 'open', blockedBy: 0, unblocks: 0 }, score: 1 }] }), { headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetch);
  const hook = renderHook(({ rev }) => useLoad(() => getSimilar('iss/1'), [rev], true, []), { initialProps: { rev: 0 } });
  const push = () => {
    act(() => publishLiveMessage({ schemaVersion: 1, id: 1, cursor: 1, kind: 'source_status', ts: '2026-10-01T00:00:00Z', summary: '' }));
    hook.rerender({ rev: 1 });
  };
  return { ...hook, fetch, push };
}

test.each([503, 500])('pushed Similar temporary %i retries to ready and never polls after success', async (status) => {
  const f = fixture(() => new Response(JSON.stringify({ title: 'Service Unavailable', status, detail: 'temporary edge upstream unavailable' }), { status, headers: { 'Content-Type': 'application/problem+json' } }));
  await act(async () => {});
  expect(f.result.current.data?.[0].item.title).toBe('initial');
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(f.fetch).toHaveBeenCalledTimes(1);
  f.push();
  await act(async () => {});
  expect(f.result.current.data?.[0].item.title).toBe('initial');
  expect(f.fetch).toHaveBeenCalledTimes(2);
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  expect(f.result.current.data?.[0].item.title).toBe('recovered');
  expect(f.fetch).toHaveBeenCalledTimes(3);
  await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
  expect(f.fetch).toHaveBeenCalledTimes(3);
});

test('canonical deliberately unconfigured Similar wire stops timer retries after push', async () => {
  // Actual Huma problem body from the unconfigured service, without its host-dependent schema URL.
  const f = fixture(() => new Response(JSON.stringify({ title: 'Service Unavailable', status: 503, detail: 'similar: embedding backend not configured', errors: [{ message: 'not configured: similar: no embedding backend configured (set RICE_EMBED_URL and RICE_EMBED_MODEL, or RICE_EMBED_MODEL=builtin-hash)' }] }), { status: 503, headers: { 'Content-Type': 'application/problem+json' } }));
  await act(async () => {});
  f.push();
  await act(async () => {});
  await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
  expect(f.fetch).toHaveBeenCalledTimes(2);
  expect(f.result.current.data?.[0].item.title).toBe('initial');
  expect(f.result.current.error).toContain('503');
  expect(f.result.current.error).toMatch(/^SimilarityNotConfigured: /);
});

test('temporary plain gateway503 is not a disabled capability error', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('temporary proxy unavailable', { status: 503, headers: { 'Content-Type': 'text/plain' } })));
  const error = await getSimilar('iss/1').catch((error: unknown) => error);
  expect(error).not.toBeInstanceOf(SimilarityNotConfigured);
});

test('pushed repeated Similar503 failures cap backoff at thirty seconds and stop when ready', async () => {
  const delays = [500, 1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000];
  const f = fixture(() => new Response('temporary upstream unavailable', { status: 503 }), delays.length + 1);
  await act(async () => {});
  f.push();
  await act(async () => {});
  for (const [index, delay] of delays.entries()) {
    await act(async () => { await vi.advanceTimersByTimeAsync(delay - 1); });
    expect(f.fetch).toHaveBeenCalledTimes(index + 2);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(f.fetch).toHaveBeenCalledTimes(index + 3);
  }
  expect(f.result.current.data?.[0].item.title).toBe('recovered');
  await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
  expect(f.fetch).toHaveBeenCalledTimes(delays.length + 2);
});
