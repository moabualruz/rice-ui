import { describe, expect, test, vi } from 'vitest';

import {
  type Count,
  createSavedViews,
  defaultSelectionLabels,
  describeCount,
  describeSelection,
  emptyView,
  firstPage,
  localPageIndex,
  pagerCursor,
  pagerHasPrevious,
  pagerNext,
  pagerPrevious,
  pagerReset,
  pageTotal,
  pageWindow,
  parseView,
  restoreView,
  selectionState,
  serializeView,
  toggleSelectAll,
  toggleSelection,
  type ViewState,
  type ViewStorage,
} from './dataView';

const sample = (): ViewState => ({
  search: 'build',
  filters: { status: ['failed', 'blocked'], mine: true, minMs: 100, owner: 'mo' },
  sort: [{ id: 'ms', desc: true }],
  columns: { order: ['name', 'ms', 'status'], hidden: ['status'], widths: { name: 240 } },
  density: 'compact',
});

describe('serialize and parse', () => {
  test('a view round trips and the text is the same for the same view', () => {
    const text = serializeView(sample());
    const parsed = parseView(text);
    expect(parsed).toEqual({ ok: true, value: sample() });
    const shuffled = { ...sample(), filters: { owner: 'mo', minMs: 100, mine: true, status: ['failed', 'blocked'] } };
    expect(serializeView(shuffled)).toBe(text);
    expect(JSON.parse(text).version).toBe(1);
  });

  test('the empty view round trips', () => {
    expect(parseView(serializeView(emptyView()))).toEqual({ ok: true, value: emptyView() });
  });

  const bad: [string, string, string][] = [
    ['not json', '{nope', 'invalid-json'],
    ['an array', '[]', 'invalid-shape'],
    ['null', 'null', 'invalid-shape'],
    ['another version', JSON.stringify({ ...JSON.parse(serializeView(emptyView())), version: 2 }), 'unsupported-version'],
    ['search not a string', JSON.stringify({ ...JSON.parse(serializeView(emptyView())), search: 4 }), 'invalid-shape'],
    ['a filter object', JSON.stringify({ ...JSON.parse(serializeView(emptyView())), filters: { a: { b: 1 } } }), 'invalid-shape'],
    ['sort without desc', JSON.stringify({ ...JSON.parse(serializeView(emptyView())), sort: [{ id: 'a' }] }), 'invalid-shape'],
    ['columns missing', JSON.stringify({ ...JSON.parse(serializeView(emptyView())), columns: null }), 'invalid-shape'],
    ['zero width', JSON.stringify({ ...JSON.parse(serializeView(emptyView())), columns: { order: [], hidden: [], widths: { a: 0 } } }), 'invalid-shape'],
    ['density', JSON.stringify({ ...JSON.parse(serializeView(emptyView())), density: 'huge' }), 'invalid-shape'],
  ];
  test.each(bad)('%s is refused with %s', (_name, text, code) => {
    const result = parseView(text);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe(code);
  });
});

describe('restoreView', () => {
  test('columns that no longer exist are dropped from order, hidden, widths and sort and named', () => {
    const view = {
      ...sample(),
      columns: { order: ['name', 'gone', 'ms'], hidden: ['old'], widths: { name: 200, gone: 90 } },
      sort: [
        { id: 'gone', desc: false },
        { id: 'ms', desc: true },
      ],
    };
    const { view: fit, dropped } = restoreView(view, ['name', 'ms', 'status']);
    expect(fit.columns).toEqual({ order: ['name', 'ms'], hidden: [], widths: { name: 200 } });
    expect(fit.sort).toEqual([{ id: 'ms', desc: true }]);
    expect(dropped.sort()).toEqual(['gone', 'old']);
  });

  test('at least one column stays visible', () => {
    const view = { ...sample(), columns: { order: [], hidden: ['a', 'b'], widths: {} } };
    expect(restoreView(view, ['a', 'b']).view.columns.hidden).toEqual(['b']);
  });
});

const memory = (): ViewStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

describe('saved views', () => {
  const make = (storage: ViewStorage) => {
    let t = 1000;
    let n = 0;
    return createSavedViews({ storage, key: 'runs', now: () => (t += 1), newId: () => `id-${++n}` });
  };

  test('overlapping saves and removals preserve invocation order after a failure', async () => {
    const views = make(memory());
    const results = await Promise.all([views.save('A', sample()), views.save('B', sample())]);
    expect(results.map((r) => r.ok)).toEqual([true, true]);
    expect(await views.list()).toMatchObject({ value: [{ name: 'A' }, { name: 'B' }] });
    await Promise.all([views.remove('id-1'), views.remove('missing'), views.save('C', sample())]);
    expect(await views.list()).toMatchObject({ value: [{ name: 'B' }, { name: 'C' }] });
  });

  test('a rejected save does not block the next mutation', async () => {
    const newId = vi
      .fn(() => 'second')
      .mockImplementationOnce(() => {
        throw new Error('ID unavailable');
      });
    const views = createSavedViews({ storage: memory(), key: 'views', newId });
    const failed = views.save('A', sample());
    const next = views.save('B', sample());
    await expect(failed).rejects.toThrow('ID unavailable');
    expect(await next).toMatchObject({ ok: true, value: { name: 'B' } });
  });

  test('save, list, replace by name and remove', async () => {
    const views = make(memory());
    expect(await views.list()).toEqual({ ok: true, value: [] });
    const a = await views.save('  Failing  ', sample());
    expect(a).toMatchObject({ ok: true, value: { id: 'id-1', name: 'Failing', view: sample() } });
    const b = await views.save('failing', { ...sample(), search: 'lint' });
    expect(b).toMatchObject({ ok: true, value: { id: 'id-1', name: 'failing' } });
    await views.save('Mine', emptyView());
    const list = await views.list();
    expect(list.ok && list.value.map((v) => [v.id, v.name, v.view.search])).toEqual([
      ['id-1', 'failing', 'lint'],
      ['id-2', 'Mine', ''],
    ]);
    const rest = await views.remove('id-1');
    expect(rest.ok && rest.value.map((v) => v.name)).toEqual(['Mine']);
  });

  test('a blank name and an unknown id are refused', async () => {
    const views = make(memory());
    expect(await views.save('   ', emptyView())).toMatchObject({ ok: false, code: 'invalid-name' });
    expect(await views.remove('nope')).toMatchObject({ ok: false, code: 'not-found' });
  });

  test('a throwing or rejecting storage answers storage-unavailable and nothing is thrown', async () => {
    const throwing: ViewStorage = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
    };
    expect(await make(throwing).list()).toMatchObject({ ok: false, code: 'storage-unavailable' });
    expect(await make(throwing).save('x', emptyView())).toMatchObject({ ok: false, code: 'storage-unavailable' });
    const rejecting: ViewStorage = { getItem: async () => null, setItem: async () => Promise.reject(new Error('quota')) };
    expect(await make(rejecting).save('x', emptyView())).toMatchObject({ ok: false, code: 'storage-unavailable' });
  });

  const corrupt: [string, string][] = [
    ['not json', '{x'],
    ['not a list', '{}'],
    ['an item without a name', JSON.stringify([{ id: 'a', updatedAt: 1, view: serializeView(emptyView()) }])],
    ['an item whose view is invalid', JSON.stringify([{ id: 'a', name: 'n', updatedAt: 1, view: '{bad' }])],
  ];
  test.each(corrupt)('stored text that is %s answers corrupt and is not overwritten by a save', async (_name, text) => {
    const storage = memory();
    storage.data.set('runs', text);
    const views = make(storage);
    expect(await views.list()).toMatchObject({ ok: false, code: 'corrupt' });
    expect(await views.save('x', emptyView())).toMatchObject({ ok: false, code: 'corrupt' });
    expect(storage.data.get('runs')).toBe(text);
  });

  test('default ids are unique within one clock tick', async () => {
    const views = createSavedViews({ storage: memory(), key: 'k', now: () => 5 });
    const a = await views.save('a', emptyView());
    const b = await views.save('b', emptyView());
    expect(a.ok && b.ok && a.value.id !== b.value.id).toBe(true);
  });

  test('two stores over one storage never replace the view of the other', async () => {
    const storage = memory();
    await createSavedViews({ storage, key: 'k', now: () => 5 }).save('a', emptyView());
    const second = createSavedViews({ storage, key: 'k', now: () => 5 });
    await second.save('b', emptyView());
    const views = await second.list();
    expect(views.ok && views.value.map((v) => v.name)).toEqual(['a', 'b']);
    expect(views.ok && new Set(views.value.map((v) => v.id)).size).toBe(2);
  });
});

describe('selection', () => {
  const ids = ['a', 'b', 'c'];
  test.each([
    [[], 'none'],
    [['a'], 'some'],
    [['a', 'b', 'c'], 'all'],
    [['a', 'b', 'c', 'z'], 'all'],
    [['z'], 'none'],
  ] as const)('selecting %j over a, b, c is %s', (selected, expected) => {
    expect(selectionState(new Set(selected), ids)).toBe(expected);
  });

  test('no rows is none, toggling flips one id and select all selects or clears the loaded rows only', () => {
    expect(selectionState(new Set(['a']), [])).toBe('none');
    expect([...toggleSelection(new Set(['a']), 'b')]).toEqual(['a', 'b']);
    expect([...toggleSelection(new Set(['a', 'b']), 'a')]).toEqual(['b']);
    expect([...toggleSelectAll(new Set(['x']), ids)].sort()).toEqual(['a', 'b', 'c', 'x']);
    expect([...toggleSelectAll(new Set(['a', 'b', 'c', 'x']), ids)]).toEqual(['x']);
  });

  test('the description says all loaded when more rows exist on the server, and never claims all of them', () => {
    expect(describeSelection(0, 3, false)).toBe(defaultSelectionLabels.none);
    expect(describeSelection(2, 3, false)).toBe('2 selected');
    expect(describeSelection(3, 3, false)).toBe('All 3 rows selected');
    expect(describeSelection(3, 3, true)).toBe('All 3 loaded rows selected');
    expect(describeSelection(1, 0, true, { some: (n) => `${n} gewaehlt` })).toBe('1 gewaehlt');
  });
});

describe('counts and page windows', () => {
  test.each([
    [{ state: 'observed', value: 0 }, '0', true],
    [{ state: 'observed', value: 12 }, '12', true],
    [{ state: 'unavailable' }, 'Unknown', false],
    [{ state: 'observed', value: -1 }, 'Unknown', false],
    [{ state: 'observed', value: 1.5 }, 'Unknown', false],
    [{ state: 'observed', value: Number.NaN }, 'Unknown', false],
  ] as [Count, string, boolean][])('%j shows %s', (count, text, known) => {
    expect(describeCount(count)).toEqual({ text, known });
  });

  test('the unknown word is replaceable', () => {
    expect(describeCount({ state: 'unavailable' }, { unknown: 'Unbekannt' }).text).toBe('Unbekannt');
  });

  test('a local page stays in range as matches disappear', () => {
    expect(localPageIndex(2, 2, 5)).toBe(2);
    expect(localPageIndex(2, 2, 4)).toBe(1);
    expect(localPageIndex(1, 2, 2)).toBe(0);
    expect(localPageIndex(1, 2, 0)).toBe(0);
  });

  test('an observed total gives the page count and a clamped range', () => {
    const total: Count = { state: 'observed', value: 120 };
    expect(pageWindow({ page: 1, pageSize: 50, total, loaded: 50 })).toMatchObject({ from: 1, to: 50, pageCount: 3, hasPrevious: false, hasNext: true, text: '1 to 50 of 120' });
    expect(pageWindow({ page: 3, pageSize: 50, total, loaded: 20 })).toMatchObject({ from: 101, to: 120, hasPrevious: true, hasNext: false, text: '101 to 120 of 120' });
    expect(pageWindow({ page: 9, pageSize: 50, total, loaded: 0 })).toMatchObject({ from: 120, to: 120 });
  });

  test('an observed zero total says no rows, an unavailable total says unknown and is never a number', () => {
    expect(pageWindow({ page: 1, pageSize: 50, total: { state: 'observed', value: 0 }, loaded: 0 })).toMatchObject({ from: 0, to: 0, pageCount: 1, text: 'No rows' });
    const unknown = pageWindow({ page: 2, pageSize: 50, total: { state: 'unavailable' }, loaded: 50 });
    expect(unknown).toMatchObject({ from: 51, to: 100, pageCount: null, hasPrevious: true, hasNext: true, text: '51 to 100, total: unknown' });
    expect(pageWindow({ page: 1, pageSize: 50, total: { state: 'unavailable' }, loaded: 0 })).toMatchObject({ from: 0, to: 0, text: 'No rows' });
    expect(pageWindow({ page: 1, pageSize: 50, total: { state: 'unavailable' }, loaded: 10 })).toMatchObject({ to: 10, hasNext: false });
  });

  test('a cursor API says whether a next page exists; sizes and pages below one are raised to one', () => {
    expect(pageWindow({ page: 1, pageSize: 50, total: { state: 'unavailable' }, loaded: 50, hasNext: false }).hasNext).toBe(false);
    expect(pageWindow({ page: 1, pageSize: 50, total: { state: 'observed', value: 500 }, loaded: 50, hasNext: false }).hasNext).toBe(false);
    expect(pageWindow({ page: 0, pageSize: 0, total: { state: 'observed', value: 3 }, loaded: 1 })).toMatchObject({ from: 1, to: 1, pageCount: 3 });
  });
});

describe('cursor paging', () => {
  test('the total is observed only for an integer; absent and "unknown" are unavailable, never zero', () => {
    expect(pageTotal({ total: 0 })).toEqual({ state: 'observed', value: 0 });
    expect(pageTotal({ total: 42 })).toEqual({ state: 'observed', value: 42 });
    expect(pageTotal({ total: 'unknown' })).toEqual({ state: 'unavailable' });
    expect(pageTotal({})).toEqual({ state: 'unavailable' });
    expect(pageTotal({ total: -1 })).toEqual({ state: 'unavailable' });
  });

  test('next pushes the cursor, previous walks back, the last page stays, going back then forward replaces the tail', () => {
    let p = firstPage();
    expect(pagerCursor(p)).toBeNull();
    expect(pagerHasPrevious(p)).toBe(false);
    expect(pagerNext(p, null)).toBe(p);
    p = pagerNext(p, 'c2');
    p = pagerNext(p, 'c3');
    expect(pagerCursor(p)).toBe('c3');
    expect(pagerHasPrevious(p)).toBe(true);
    p = pagerPrevious(p);
    expect(pagerCursor(p)).toBe('c2');
    p = pagerNext(p, 'other');
    expect(p.stack).toEqual([null, 'c2', 'other']);
    expect(pagerPrevious(firstPage())).toEqual(firstPage());
    expect(pagerReset()).toEqual(firstPage());
  });
});
