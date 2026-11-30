import { describe, expect, test } from 'vitest';

import { emptyView, type ViewState } from './dataView.js';
import { readViewRouteParams, viewRouteParams } from './viewRoute.js';

const view: ViewState = {
  search: 'build',
  filters: { status: ['success', 'danger'], mine: true, after: 3 },
  sort: [
    { id: 'name', desc: false },
    { id: 'ms', desc: true },
  ],
  columns: { order: ['ms', 'name'], hidden: ['status'], widths: { name: 120 } },
  density: 'compact',
};

describe('viewRouteParams and readViewRouteParams', () => {
  test('a view and its selection survive the route, except the column widths', () => {
    const params = viewRouteParams(view, ['b', 'a', 'b']);
    expect(params.viewSelected).toBe('["b","a"]');
    expect(readViewRouteParams(params)).toEqual({ view: { ...view, columns: { ...view.columns, widths: {} } }, selected: ['b', 'a'] });
  });

  test('sort column ids retain hyphens and commas after a URL round trip', () => {
    const sort = [
      { id: '-active', desc: false },
      { id: 'team,name', desc: true },
    ];
    const query = new URLSearchParams(viewRouteParams({ ...emptyView(), sort })).toString();
    expect(readViewRouteParams(Object.fromEntries(new URLSearchParams(query))).view.sort).toEqual(sort);
  });

  test('the empty view writes empty strings and reads back as the empty view', () => {
    const params = viewRouteParams(emptyView());
    expect(Object.values(params).every((v) => v === '')).toBe(true);
    expect(readViewRouteParams(params)).toEqual({ view: emptyView(), selected: [] });
    expect(readViewRouteParams({})).toEqual({ view: emptyView(), selected: [] });
  });

  test('a prefix keeps two tables apart', () => {
    const params = { ...viewRouteParams(view, [], { prefix: 'runs' }), ...viewRouteParams(emptyView(), ['x'], { prefix: 'jobs' }) };
    expect(readViewRouteParams(params, { prefix: 'runs' }).view.search).toBe('build');
    expect(readViewRouteParams(params, { prefix: 'jobs' })).toEqual({ view: emptyView(), selected: ['x'] });
  });

  test('malformed parameters fall back per field and never throw', () => {
    const read = readViewRouteParams({
      viewSort: '[{"id":"name","desc":false},{"id":"ms","desc":"true"}]',
      viewFilters: '{"ok":"yes","bad":{"x":1},"nan":null}',
      viewOrder: 'not json',
      viewHidden: '[1,"a","a",""]',
      viewDensity: 'roomy',
      viewSelected: '{"a":1}',
    });
    expect(read.view.sort).toEqual([]);
    expect(read.view.filters).toEqual({ ok: 'yes' });
    expect(read.view.columns).toEqual({ order: [], hidden: [], widths: {} });
    expect(read.view.density).toBe('comfortable');
    expect(read.selected).toEqual([]);
    expect(readViewRouteParams({ viewFilters: '[1]' }).view.filters).toEqual({});
  });
});
