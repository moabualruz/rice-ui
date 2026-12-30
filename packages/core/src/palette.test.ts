import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { arrangePalette, createPaletteSearch, filterPaletteItems, type PaletteItem, type PaletteSection, paletteRowCount, scoreItem } from './palette';

const item = (id: string, label: string, section = 's', extra: Partial<PaletteItem> = {}): PaletteItem => ({ id, label, section, ...extra });

describe('score and filter', () => {
  test.each([
    ['prefix', item('1', 'Frontier'), 'fro', 3],
    ['word prefix', item('1', 'Open the frontier'), 'fro', 2],
    ['contains', item('1', 'Refrontier'), 'fro', 1],
    ['keyword prefix', item('1', 'Zebra', 's', { keywords: ['iss:138'] }), 'iss', 2],
    ['keyword contains', item('1', 'Zebra', 's', { keywords: ['abc-iss'] }), 'iss', 1],
    ['none', item('1', 'Zebra'), 'fro', 0],
    ['empty query', item('1', 'Zebra'), '  ', 1],
    ['case', item('1', 'FRONTIER'), 'frontier', 3],
  ] as [string, PaletteItem, string, number][])('%s', (_n, it, q, want) => {
    expect(scoreItem(it, q)).toBe(want);
  });

  test('matches are ordered by score then by their first order', () => {
    const items = [item('a', 'Open the frontier'), item('b', 'Frontier'), item('c', 'Refrontier'), item('d', 'Frontier two'), item('e', 'None')];
    expect(filterPaletteItems(items, 'fro').map((i) => i.id)).toEqual(['b', 'd', 'a', 'c']);
    expect(filterPaletteItems(items, '').map((i) => i.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});

describe('arrange', () => {
  const go: PaletteSection = { id: 'go', title: 'Go to', items: [item('g1', 'Frontier', 'go'), item('g2', 'Reports', 'go'), item('g3', 'Audit', 'go')] };
  const cmds: PaletteSection = { id: 'cmd', title: 'Commands', items: [item('c1', 'Reload', 'cmd'), item('c2', 'Frontier refresh', 'cmd')] };

  test('an empty query shows recent first, then each section trimmed, and counts rows', () => {
    const out = arrangePalette({ query: '', sections: [go, cmds], recent: [item('g2', 'Reports', 'go')], emptyLimit: 2 });
    expect(out.map((s) => [s.id, s.items.map((i) => i.id)])).toEqual([
      ['recent', ['g2']],
      ['go', ['g1', 'g3']],
      ['cmd', ['c1', 'c2']],
    ]);
    expect(paletteRowCount(out)).toBe(5);
    expect(arrangePalette({ query: ' ', sections: [go], recentTitle: 'Zuletzt', recent: [item('x', 'X')] })[0]?.title).toBe('Zuletzt');
  });

  test('a query filters each section, drops empty ones, and puts the server sections after, without repeating an id', () => {
    const found: PaletteSection[] = [{ id: 'items', title: 'Items', items: [item('i1', 'Frontier bug', 'items'), item('g1', 'Frontier', 'items')] }];
    const out = arrangePalette({ query: 'front', sections: [go, cmds], found });
    expect(out.map((s) => [s.id, s.items.map((i) => i.id)])).toEqual([
      ['go', ['g1']],
      ['cmd', ['c2']],
      ['items', ['i1']],
    ]);
    expect(arrangePalette({ query: 'zzz', sections: [go, cmds] })).toEqual([]);
  });
});

describe('search', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const section = (title: string): PaletteSection[] => [{ id: 'items', title: 'Items', items: [item(title, title, 'items')] }];
  const deferred = () => {
    let resolve!: (v: PaletteSection[]) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<PaletteSection[]>((a, b) => {
      resolve = a;
      reject = b;
    });
    return { promise, resolve, reject };
  };

  test('typing waits for the debounce, then loads, then is ready; an empty query is idle at once', async () => {
    const search = vi.fn(async (q: string) => section(q));
    const s = createPaletteSearch({ search, debounceMs: 100 });
    const seen: string[] = [];
    s.subscribe(() => seen.push(s.getState().status));
    s.setQuery('ab');
    expect(s.getState().status).toBe('loading');
    await vi.advanceTimersByTimeAsync(99);
    expect(search).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(search).toHaveBeenCalledWith('ab', expect.any(AbortSignal));
    expect(s.getState()).toMatchObject({ status: 'ready', query: 'ab' });
    s.setQuery('   ');
    expect(s.getState()).toEqual({ status: 'idle', query: '', sections: [] });
    expect(seen).toEqual(['loading', 'ready', 'idle']);
  });

  test('typing again before the debounce ends starts only one search, for the last query', async () => {
    const search = vi.fn(async (q: string) => section(q));
    const s = createPaletteSearch({ search, debounceMs: 100 });
    s.setQuery('a');
    await vi.advanceTimersByTimeAsync(60);
    s.setQuery('ab');
    await vi.advanceTimersByTimeAsync(100);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search.mock.calls[0]?.[0]).toBe('ab');
  });

  test('a slow answer for an older query never overwrites the newer one, and the older request is aborted', async () => {
    const first = deferred();
    const second = deferred();
    const signals: AbortSignal[] = [];
    const search = vi.fn((q: string, signal: AbortSignal) => {
      signals.push(signal);
      return q === 'a' ? first.promise : second.promise;
    });
    const s = createPaletteSearch({ search, debounceMs: 10 });
    s.setQuery('a');
    await vi.advanceTimersByTimeAsync(10);
    s.setQuery('ab');
    expect(signals[0]?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(10);
    second.resolve(section('ab'));
    await vi.advanceTimersByTimeAsync(0);
    first.resolve(section('a'));
    await vi.advanceTimersByTimeAsync(0);
    expect(s.getState()).toMatchObject({ status: 'ready', query: 'ab' });
    expect(s.getState().sections[0]?.items[0]?.id).toBe('ab');
  });

  test('the last rows stay while the next query loads; a failure is state error with a stable code and clears the rows', async () => {
    const s = createPaletteSearch({ search: async (q) => (q === 'bad' ? Promise.reject(new Error('offline')) : section(q)), debounceMs: 10 });
    s.setQuery('ok');
    await vi.advanceTimersByTimeAsync(10);
    s.setQuery('bad');
    expect(s.getState()).toMatchObject({ status: 'loading' });
    expect(s.getState().sections).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(10);
    expect(s.getState()).toEqual({ status: 'error', query: 'bad', sections: [], error: { code: 'search-failed', message: 'offline' } });
  });

  test('a non Error rejection is worded, and nothing runs after dispose', async () => {
    const s = createPaletteSearch({ search: async () => Promise.reject('plain'), debounceMs: 5 });
    s.setQuery('x');
    await vi.advanceTimersByTimeAsync(5);
    expect(s.getState().error?.message).toBe('plain');
    const search = vi.fn(async () => []);
    const t = createPaletteSearch({ search, debounceMs: 5 });
    t.setQuery('y');
    t.dispose();
    await vi.advanceTimersByTimeAsync(20);
    t.setQuery('z');
    await vi.advanceTimersByTimeAsync(20);
    expect(search).not.toHaveBeenCalled();
  });
});

test('an accent written as its own mark finds the composed letter', () => {
  const cafe: PaletteItem = { id: '1', section: 's', label: 'Caf\u00e9' };
  expect(filterPaletteItems([cafe], 'Cafe\u0301')).toEqual([cafe]);
});

test('a synchronous search failure clears loading', async () => {
  vi.useFakeTimers();
  try {
    const s = createPaletteSearch({
      search: () => {
        throw new Error('invalid query');
      },
      debounceMs: 10,
    });
    s.setQuery('abc');
    await vi.advanceTimersByTimeAsync(10);
    expect(s.getState()).toEqual({ status: 'error', query: 'abc', sections: [], error: { code: 'search-failed', message: 'invalid query' } });
  } finally {
    vi.useRealTimers();
  }
});
