// The state of a data view (ticket rice-ui-v1/18), headless and platform free: what a person chose on a table or a list
// (filters, sort, columns, density), how it is saved and restored, how a selection and a page range are described, and how
// a count is shown. The web DataTable and the native DataTable both read this, so a saved view means the same thing on
// every client (carrier for CB-13), and the rule of doc 50 holds everywhere: zero is shown only for an observed zero, and
// an unavailable source shows as unknown.
//
// Error codes are lowercase kebab-case (T14): invalid-json, invalid-shape, unsupported-version, storage-unavailable,
// corrupt, invalid-name, not-found.

export const VIEW_VERSION = 1;

export type Density = 'comfortable' | 'compact';
export type FilterValue = string | number | boolean | string[];
export type SortEntry = { id: string; desc: boolean };

export type ViewState = {
  /** Free-text search typed in the filter bar. */
  search: string;
  /** Product filters by field id; the shape of a value is the product's. */
  filters: Record<string, FilterValue>;
  sort: SortEntry[];
  columns: {
    /** Column ids in display order; empty means the table's own order. */
    order: string[];
    hidden: string[];
    /** Pixel widths of resized columns. */
    widths: Record<string, number>;
  };
  density: Density;
};

export const emptyView = (): ViewState => ({ search: '', filters: {}, sort: [], columns: { order: [], hidden: [], widths: {} }, density: 'comfortable' });

export type ViewErrorCode = 'invalid-json' | 'invalid-shape' | 'unsupported-version' | 'storage-unavailable' | 'corrupt' | 'invalid-name' | 'not-found';
export type ViewError = { ok: false; code: ViewErrorCode; message: string };
export type Result<T> = { ok: true; value: T } | ViewError;
const fail = (code: ViewErrorCode, message: string): ViewError => ({ ok: false, code, message });

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const isFilterValue = (v: unknown): v is FilterValue => typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || isStrings(v);

/** serializeView writes a view as JSON with a version and a fixed key order, so the same view is the same text. */
export function serializeView(view: ViewState): string {
  const sortedKeys = <T>(record: Record<string, T>) =>
    Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((k) => [k, record[k] as T]),
    );
  return JSON.stringify({
    version: VIEW_VERSION,
    search: view.search,
    filters: sortedKeys(view.filters),
    sort: view.sort.map(({ id, desc }) => ({ id, desc })),
    columns: { order: [...view.columns.order], hidden: [...view.columns.hidden], widths: sortedKeys(view.columns.widths) },
    density: view.density,
  });
}

/** parseView reads what serializeView wrote. It checks every field and never trusts the shape of stored text. */
export function parseView(text: string): Result<ViewState> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('invalid-json', 'The saved view is not valid JSON.');
  }
  if (!isRecord(raw)) return fail('invalid-shape', 'The saved view is not an object.');
  if (raw.version !== VIEW_VERSION) return fail('unsupported-version', `The saved view has version ${String(raw.version)}; this client reads version ${VIEW_VERSION}.`);
  const { search, filters, sort, columns, density } = raw;
  if (typeof search !== 'string') return fail('invalid-shape', 'search must be a string.');
  if (!isRecord(filters) || !Object.values(filters).every(isFilterValue)) return fail('invalid-shape', 'filters must map field ids to strings, numbers, booleans or string lists.');
  if (!Array.isArray(sort) || !sort.every((s) => isRecord(s) && typeof s.id === 'string' && typeof s.desc === 'boolean'))
    return fail('invalid-shape', 'sort must be a list of { id, desc }.');
  if (!isRecord(columns) || !isStrings(columns.order) || !isStrings(columns.hidden) || !isRecord(columns.widths))
    return fail('invalid-shape', 'columns must hold order, hidden and widths.');
  const widths = columns.widths as Record<string, unknown>;
  if (!Object.values(widths).every((w) => typeof w === 'number' && Number.isFinite(w) && w > 0)) return fail('invalid-shape', 'column widths must be positive numbers.');
  if (density !== 'comfortable' && density !== 'compact') return fail('invalid-shape', 'density must be comfortable or compact.');
  return {
    ok: true,
    value: {
      search,
      filters: { ...(filters as Record<string, FilterValue>) },
      sort: (sort as SortEntry[]).map(({ id, desc }) => ({ id, desc })),
      columns: { order: [...columns.order], hidden: [...columns.hidden], widths: { ...(widths as Record<string, number>) } },
      density,
    },
  };
}

/**
 * restoreView fits a stored view to the columns the table has now. A column that no longer exists is dropped from the
 * order, the hidden list, the widths and the sort, and named in `dropped`, so a renamed column never breaks a saved view
 * and the person is told what was left out. At least one column stays visible.
 */
export function restoreView(view: ViewState, columnIds: readonly string[]): { view: ViewState; dropped: string[] } {
  const known = new Set(columnIds);
  const dropped = new Set<string>();
  const keep = (id: string) => {
    if (known.has(id)) return true;
    dropped.add(id);
    return false;
  };
  const order = view.columns.order.filter(keep);
  let hidden = view.columns.hidden.filter(keep);
  const widths = Object.fromEntries(Object.entries(view.columns.widths).filter(([id]) => keep(id)));
  const sort = view.sort.filter((s) => keep(s.id));
  if (columnIds.length > 0 && columnIds.every((id) => hidden.includes(id))) hidden = hidden.filter((id) => id !== columnIds[0]);
  return { view: { ...view, sort, columns: { order, hidden, widths } }, dropped: [...dropped] };
}

/** The storage a saved view lives in: browser localStorage, an AsyncStorage adapter or a test double. */
export type ViewStorage = {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
};

export type SavedView = { id: string; name: string; updatedAt: number; view: ViewState };

export type SavedViews = {
  list(): Promise<Result<SavedView[]>>;
  /** Saves under a name; a name that already exists is replaced and keeps its id. */
  save(name: string, view: ViewState): Promise<Result<SavedView>>;
  remove(id: string): Promise<Result<SavedView[]>>;
};

/**
 * createSavedViews keeps the named views of one table under one storage key. Every storage call is inside try and catch:
 * a blocked or full storage (a private window, a quota) answers storage-unavailable and the table keeps working with the
 * view in memory. Stored text that does not parse answers corrupt and is never merged into the list.
 */
export function createSavedViews({ storage, key, now = () => Date.now(), newId }: { storage: ViewStorage; key: string; now?: () => number; newId?: () => string }): SavedViews {
  let counter = 0;
  const makeId = newId ?? (() => `view-${now().toString(36)}-${(counter++).toString(36)}`);

  async function read(): Promise<Result<SavedView[]>> {
    let text: string | null;
    try {
      text = await storage.getItem(key);
    } catch {
      return fail('storage-unavailable', 'The saved views could not be read from storage.');
    }
    if (text === null || text === undefined) return { ok: true, value: [] };
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return fail('corrupt', 'The stored list of views is not valid JSON.');
    }
    if (!Array.isArray(raw)) return fail('corrupt', 'The stored list of views is not a list.');
    const views: SavedView[] = [];
    for (const item of raw) {
      if (!isRecord(item) || typeof item.id !== 'string' || typeof item.name !== 'string' || typeof item.updatedAt !== 'number' || typeof item.view !== 'string')
        return fail('corrupt', 'A stored view is missing its id, name, time or state.');
      const parsed = parseView(item.view);
      if (!parsed.ok) return fail('corrupt', `The stored view "${item.name}" cannot be read: ${parsed.message}`);
      views.push({ id: item.id, name: item.name, updatedAt: item.updatedAt, view: parsed.value });
    }
    return { ok: true, value: views };
  }

  async function write(views: SavedView[]): Promise<ViewError | null> {
    try {
      await storage.setItem(key, JSON.stringify(views.map((v) => ({ id: v.id, name: v.name, updatedAt: v.updatedAt, view: serializeView(v.view) }))));
      return null;
    } catch {
      return fail('storage-unavailable', 'The saved views could not be written to storage.');
    }
  }

  let pending: Promise<unknown> = Promise.resolve();
  function serialize<A extends unknown[], T>(operation: (...args: A) => Promise<T>) {
    return (...args: A) => {
      const result = pending.then(() => operation(...args));
      pending = result.catch(() => undefined);
      return result;
    };
  }

  return {
    list: read,
    save: serialize(async (name, view) => {
      const trimmed = name.trim();
      if (trimmed === '') return fail('invalid-name', 'A saved view needs a name.');
      const current = await read();
      if (!current.ok) return current;
      const existing = current.value.find((v) => v.name.toLowerCase() === trimmed.toLowerCase());
      let id = existing?.id;
      if (id === undefined) {
        // Another store over the same storage may have made the same id.
        const made = makeId();
        id = made;
        for (let n = 1; current.value.some((v) => v.id === id); n++) id = `${made}-${n}`;
      }
      const saved: SavedView = { id, name: trimmed, updatedAt: now(), view };
      const failure = await write([...current.value.filter((v) => v.id !== saved.id), saved]);
      return failure ?? { ok: true, value: saved };
    }),
    remove: serialize(async (id) => {
      const current = await read();
      if (!current.ok) return current;
      if (!current.value.some((v) => v.id === id)) return fail('not-found', `No saved view has the id ${id}.`);
      const rest = current.value.filter((v) => v.id !== id);
      return (await write(rest)) ?? { ok: true, value: rest };
    }),
  };
}

// ---- selection ----

export type SelectionState = 'none' | 'some' | 'all';

/** The state of a select-all box over the rows now loaded. */
export function selectionState(selected: ReadonlySet<string>, loadedIds: readonly string[]): SelectionState {
  if (loadedIds.length === 0) return 'none';
  const count = loadedIds.filter((id) => selected.has(id)).length;
  return count === 0 ? 'none' : count === loadedIds.length ? 'all' : 'some';
}

export const toggleSelection = (selected: ReadonlySet<string>, id: string): Set<string> => {
  const next = new Set(selected);
  if (!next.delete(id)) next.add(id);
  return next;
};

/** Select all selects the loaded rows; when all are selected it clears them. Rows not loaded are never selected silently. */
export const toggleSelectAll = (selected: ReadonlySet<string>, loadedIds: readonly string[]): Set<string> =>
  selectionState(selected, loadedIds) === 'all' ? new Set([...selected].filter((id) => !loadedIds.includes(id))) : new Set([...selected, ...loadedIds]);

export type SelectionLabels = {
  none: string;
  some: (count: number) => string;
  /** The wording when every loaded row is selected but more rows exist on the server. */
  allLoaded: (count: number) => string;
  all: (count: number) => string;
};
export const defaultSelectionLabels: SelectionLabels = {
  none: 'None selected',
  some: (count) => `${count} selected`,
  allLoaded: (count) => `All ${count} loaded rows selected`,
  all: (count) => `All ${count} rows selected`,
};

export function describeSelection(selectedCount: number, loadedCount: number, hasMore: boolean, labels: Partial<SelectionLabels> = {}): string {
  const l = { ...defaultSelectionLabels, ...labels };
  if (selectedCount === 0) return l.none;
  if (selectedCount === loadedCount && loadedCount > 0) return hasMore ? l.allLoaded(loadedCount) : l.all(loadedCount);
  return l.some(selectedCount);
}

// ---- counts and page ranges ----

/** A count the source reported, or the fact that it could not (doc 50: an unavailable source is unknown, never zero). */
export type Count = { state: 'observed'; value: number } | { state: 'unavailable' };

export type CountLabels = { unknown: string };
export const defaultCountLabels: CountLabels = { unknown: 'Unknown' };

/** describeCount shows zero only for an observed zero; an unavailable count, or a value that is not a count, is the unknown word. */
export function describeCount(count: Count, labels: Partial<CountLabels> = {}): { text: string; known: boolean } {
  const l = { ...defaultCountLabels, ...labels };
  if (count.state === 'observed' && Number.isInteger(count.value) && count.value >= 0) return { text: String(count.value), known: true };
  return { text: l.unknown, known: false };
}

/** Keep a zero-based local page within the filtered rows, including an empty result. */
export function localPageIndex(index: number, pageSize: number, matched: number): number {
  const last = Math.ceil(matched / Math.max(1, Math.floor(pageSize))) - 1;
  return Math.max(0, Math.min(index, last));
}

export type PageInput = {
  page: number;
  pageSize: number;
  total: Count;
  loaded: number;
  /** Overrides the guess from what was loaded: a cursor API knows whether a next page exists. */
  hasNext?: boolean;
};
export type PageLabels = {
  /** "1 to 50 of 4213" */
  range: (from: number, to: number, total: number) => string;
  /** "1 to 50, total unknown" */
  rangeUnknown: (from: number, to: number, unknownWord: string) => string;
  none: string;
};
export const defaultPageLabels: PageLabels = {
  range: (from, to, total) => `${from} to ${to} of ${total}`,
  rangeUnknown: (from, to, unknown) => `${from} to ${to}, total: ${unknown.toLowerCase()}`,
  none: 'No rows',
};

export type PageWindow = { from: number; to: number; pageCount: number | null; hasPrevious: boolean; hasNext: boolean; text: string };

/**
 * pageWindow describes page `page` (1 based) of a list. With an observed total the page count is known and the range is
 * clamped to it; with an unavailable total the page count is null, `hasNext` follows what was loaded, and the text says the
 * total is unknown instead of showing a number.
 */
export function pageWindow({ page, pageSize, total, loaded, hasNext }: PageInput, labels: Partial<PageLabels & CountLabels> = {}): PageWindow {
  const l = { ...defaultPageLabels, ...defaultCountLabels, ...labels };
  const size = Math.max(1, Math.floor(pageSize));
  const current = Math.max(1, Math.floor(page));
  const known = describeCount(total, labels);
  const start = (current - 1) * size;
  if (known.known && total.state === 'observed') {
    const pageCount = Math.max(1, Math.ceil(total.value / size));
    const from = total.value === 0 ? 0 : Math.min(start + 1, total.value);
    const to = Math.min(start + size, total.value);
    return { from, to, pageCount, hasPrevious: current > 1, hasNext: hasNext ?? current < pageCount, text: total.value === 0 ? l.none : l.range(from, to, total.value) };
  }
  const to = start + Math.max(0, Math.min(size, loaded));
  const from = loaded === 0 ? 0 : start + 1;
  return { from, to, pageCount: null, hasPrevious: current > 1, hasNext: hasNext ?? loaded >= size, text: loaded === 0 ? l.none : l.rangeUnknown(from, to, l.unknown) };
}

// ---- cursor paging (api/v1 pagination: an opaque nextCursor, total an integer or "unknown") ----

/** The page object of an api/v1 list response. */
export type PageEnvelope = { limit: number; cursor?: string; nextCursor: string | null; total?: number | 'unknown' };

/** pageTotal reads the total of a page: an integer is observed, an absent or "unknown" total is unavailable, never an invented zero. */
export function pageTotal(page: Pick<PageEnvelope, 'total'>): Count {
  const { total } = page;
  return typeof total === 'number' && Number.isInteger(total) && total >= 0 ? { state: 'observed', value: total } : { state: 'unavailable' };
}

/** The cursors visited, first page first (null is the first page): Previous walks back without asking the server for a cursor. */
export type CursorPager = { readonly stack: readonly (string | null)[]; readonly index: number };

export const firstPage = (): CursorPager => ({ stack: [null], index: 0 });
export const pagerCursor = (pager: CursorPager): string | null => pager.stack[pager.index] ?? null;
export const pagerHasPrevious = (pager: CursorPager): boolean => pager.index > 0;

/** Moves to the page after the current one. A null nextCursor (the last page) leaves the pager where it is. */
export function pagerNext(pager: CursorPager, nextCursor: string | null): CursorPager {
  if (nextCursor === null) return pager;
  return { stack: [...pager.stack.slice(0, pager.index + 1), nextCursor], index: pager.index + 1 };
}

export const pagerPrevious = (pager: CursorPager): CursorPager => (pager.index > 0 ? { stack: pager.stack, index: pager.index - 1 } : pager);

/** A changed filter, sort or search starts again from the first page. */
export const pagerReset = firstPage;
