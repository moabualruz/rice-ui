import { type Density, emptyView, type FilterValue, type SortEntry, type ViewState } from './dataView.js';

// A data view in the route: the search, sort, product filters, column order, hidden columns, density and the selected row
// ids of a DataTable as URL query parameters, so a link or a reload brings the person back to the same rows. Transport
// only: the product owns its router and keeps its unrelated parameters. Column widths stay out of the route (they belong
// to a saved view, see createSavedViews). Reading never trusts the text: a malformed parameter falls back to the empty
// view's value for that field and the rest still applies.

export type ViewRouteOptions = {
  /** Prepended to every parameter name, so two tables on one screen keep separate parameters. Defaults to "view". */
  prefix?: string;
};

export type ViewRoute = { view: ViewState; selected: string[] };

const names = (prefix: string) => ({
  search: `${prefix}Search`,
  sort: `${prefix}Sort`,
  filters: `${prefix}Filters`,
  order: `${prefix}Order`,
  hidden: `${prefix}Hidden`,
  density: `${prefix}Density`,
  selected: `${prefix}Selected`,
});

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFilterValue = (v: unknown): v is FilterValue =>
  typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (Array.isArray(v) && v.every((x) => typeof x === 'string'));

function json(raw: string | undefined): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** A JSON list of distinct non-empty strings, or an empty list. */
function ids(raw: string | undefined): string[] {
  const value = json(raw);
  return Array.isArray(value) && value.every((x) => typeof x === 'string' && x.length > 0) ? [...new Set(value as string[])] : [];
}

/** The sort as `name,-ms`: a leading minus is descending. */
function sortText(sort: SortEntry[]): string {
  return sort.map(({ id, desc }) => `${desc ? '-' : ''}${id}`).join(',');
}

function readSort(raw: string | undefined): SortEntry[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const sort: SortEntry[] = [];
  for (const part of raw.split(',')) {
    const desc = part.startsWith('-');
    const id = desc ? part.slice(1) : part;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    sort.push({ id, desc });
  }
  return sort;
}

/**
 * viewRouteParams writes a view, and optionally the selected row ids, as query parameters. A field at its empty value is
 * written as an empty string, so the product can drop it from the URL or overwrite an older value.
 */
export function viewRouteParams(view: ViewState, selected: Iterable<string> = [], options: ViewRouteOptions = {}): Record<string, string> {
  const n = names(options.prefix ?? 'view');
  const list = (items: readonly string[]) => (items.length ? JSON.stringify(items) : '');
  const filterKeys = Object.keys(view.filters).sort();
  return {
    [n.search]: view.search,
    [n.sort]: sortText(view.sort),
    [n.filters]: filterKeys.length ? JSON.stringify(Object.fromEntries(filterKeys.map((k) => [k, view.filters[k]]))) : '',
    [n.order]: list(view.columns.order),
    [n.hidden]: list(view.columns.hidden),
    [n.density]: view.density === 'comfortable' ? '' : view.density,
    [n.selected]: list([...new Set(selected)]),
  };
}

/** readViewRouteParams reads what viewRouteParams wrote; a missing or malformed parameter takes the empty view's value. */
export function readViewRouteParams(params: Readonly<Record<string, string | undefined>>, options: ViewRouteOptions = {}): ViewRoute {
  const n = names(options.prefix ?? 'view');
  const empty = emptyView();
  const rawFilters = json(params[n.filters]);
  const filters = isRecord(rawFilters) ? Object.fromEntries(Object.entries(rawFilters).filter(([, v]) => isFilterValue(v))) : {};
  const density: Density = params[n.density] === 'compact' ? 'compact' : 'comfortable';
  return {
    view: {
      ...empty,
      search: params[n.search] ?? '',
      sort: readSort(params[n.sort]),
      filters: filters as Record<string, FilterValue>,
      columns: { order: ids(params[n.order]), hidden: ids(params[n.hidden]), widths: {} },
      density,
    },
    selected: ids(params[n.selected]),
  };
}
