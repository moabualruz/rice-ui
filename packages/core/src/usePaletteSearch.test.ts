import { act, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import type { PaletteSection } from './palette';
import { usePaletteSearch } from './usePaletteSearch';

const rows = (q: string): PaletteSection[] => [{ id: 'items', title: 'Items', items: [{ id: q, label: q, section: 'items' }] }];
type Search = (query: string, signal: AbortSignal) => Promise<readonly PaletteSection[]>;
type Props = { query: string; search?: Search; debounceMs?: number };
const mount = (initialProps: Props, wrapper?: typeof StrictMode) =>
  renderHook(({ query, search, debounceMs = 50 }: Props) => usePaletteSearch(query, search, debounceMs), { initialProps, wrapper });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

test('a new search function on every render keeps the wait, the request and the rows, and answers the next query', async () => {
  const calls: string[] = [];
  const search =
    (name: string): Search =>
    async (q) => {
      calls.push(`${name}:${q}`);
      return rows(q);
    };
  const { result, rerender } = mount({ query: 'a', search: search('first') });
  expect(result.current.status).toBe('loading');
  await wait(30);
  rerender({ query: 'a', search: search('second') });
  await wait(30);
  expect(result.current).toMatchObject({ status: 'ready', query: 'a', sections: rows('a') });
  rerender({ query: 'a', search: search('third') });
  await wait(100);
  expect(result.current.status).toBe('ready');
  rerender({ query: 'ab', search: search('third') });
  await wait(60);
  expect(result.current.sections).toEqual(rows('ab'));
  expect(calls).toEqual(['second:a', 'third:ab']);
});

test('it works in StrictMode', async () => {
  const { result } = mount({ query: 'a', search: async (q) => rows(q) }, StrictMode);
  await wait(60);
  expect(result.current).toMatchObject({ status: 'ready', sections: rows('a') });
});

test('an empty query, a removed search and an unmount each abort the request', async () => {
  const signals: AbortSignal[] = [];
  const search: Search = (_q, signal) => {
    signals.push(signal);
    return new Promise(() => {});
  };
  const { result, rerender, unmount } = mount({ query: 'a', search });
  await wait(60);
  rerender({ query: '', search });
  expect(signals[0]?.aborted).toBe(true);
  expect(result.current.status).toBe('idle');
  rerender({ query: 'b', search });
  await wait(60);
  rerender({ query: 'b' });
  expect(signals[1]?.aborted).toBe(true);
  expect(result.current).toEqual({ status: 'idle', query: '', sections: [] });
  rerender({ query: 'b', search });
  await wait(60);
  unmount();
  expect(signals[2]?.aborted).toBe(true);
});

test('another debounce asks again for the query on the screen', async () => {
  const search = vi.fn<Search>(async (q) => rows(q));
  const { result, rerender } = mount({ query: 'a', search });
  await wait(20);
  rerender({ query: 'a', search, debounceMs: 10 });
  await wait(20);
  expect(result.current.status).toBe('ready');
  expect(search).toHaveBeenCalledTimes(1);
});

test('no render with a new query shows the state of the old one', async () => {
  const seen: string[] = [];
  const { rerender } = renderHook(
    ({ query }: Props) => {
      const found = usePaletteSearch(query, async (q) => rows(q), 50);
      seen.push(`${query}:${found.status}:${found.query}`);
    },
    { initialProps: { query: '' } as Props },
  );
  rerender({ query: 'a' });
  await wait(60);
  rerender({ query: 'ab ' });
  await wait(60);
  rerender({ query: '' });
  expect([...new Set(seen)]).toEqual([':idle:', 'a:loading:a', 'a:ready:a', 'ab :loading:ab', 'ab :ready:ab']);
});
