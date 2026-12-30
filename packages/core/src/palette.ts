// The command palette model (ticket rice-ui-v1/17), headless: which rows show for a query, in which sections and order, and
// how a search that runs on a server is kept honest (debounced, the newest request wins, a stale answer is dropped, a
// failure is a state and not a throw). The web CommandPalette and the native search screen both read it, so the two
// clients rank, group and word states the same way. Words are the product's: an item carries its own label, section and
// keyboard hint; nothing here names a product.
//
// Error codes are lowercase kebab-case (T14): search-failed.

export type PaletteItem = {
  id: string;
  label: string;
  /** The section it belongs to (a section id). */
  section: string;
  /** Extra words the query also matches (an id, an alias). */
  keywords?: readonly string[];
  /** The keyboard hint the product shows beside the row ("G F", "Mod+K"). */
  hint?: string;
  /** A short second line (the kind and the repository of an item, for example). */
  description?: string;
};

export type PaletteSection = { id: string; title: string; items: PaletteItem[] };

const norm = (s: string) => s.normalize('NFC').toLocaleLowerCase();

/** 3 = starts with the query, 2 = a word starts with it, 1 = contains it, 0 = no match; a keyword counts one step lower than the label. */
export function scoreItem(item: PaletteItem, query: string): number {
  const q = norm(query.trim());
  if (q === '') return 1;
  const label = norm(item.label);
  if (label.startsWith(q)) return 3;
  if (label.split(/[\s\-_/.:]+/).some((w) => w.startsWith(q))) return 2;
  if (label.includes(q)) return 1;
  for (const k of item.keywords ?? []) {
    const word = norm(k);
    if (word.startsWith(q)) return 2;
    if (word.includes(q)) return 1;
  }
  return 0;
}

/** filterPaletteItems keeps the items that match and orders them by score, then by their original order. */
export function filterPaletteItems(items: readonly PaletteItem[], query: string): PaletteItem[] {
  return items
    .map((item, index) => ({ item, index, score: scoreItem(item, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((r) => r.item);
}

export type ArrangeInput = {
  query: string;
  /** The product's own sections (go to, commands, scopes). */
  sections: readonly PaletteSection[];
  /** Items the person chose lately, shown first while the query is empty. */
  recent?: readonly PaletteItem[];
  recentTitle?: string;
  /** What the server found for the query, as sections; shown after the local sections. */
  found?: readonly PaletteSection[];
  /** At most this many local rows per section while the query is empty (a long list is not a menu). Default 8. */
  emptyLimit?: number;
};

/**
 * arrangePalette is the list the palette shows. With no query: recent items first, then each section trimmed to emptyLimit.
 * With a query: each local section filtered and ranked, sections with nothing dropped, then the server's sections; an item
 * that appears twice (an id in both) is shown once, in its first place.
 */
export function arrangePalette({ query, sections, recent = [], recentTitle = 'Recent', found = [], emptyLimit = 8 }: ArrangeInput): PaletteSection[] {
  const q = query.trim();
  const seen = new Set<string>();
  const once = (items: readonly PaletteItem[]) => {
    const fresh: PaletteItem[] = [];
    for (const i of items) {
      if (seen.has(i.id)) continue;
      seen.add(i.id);
      fresh.push(i);
    }
    return fresh;
  };
  const out: PaletteSection[] = [];
  if (q === '') {
    const first = once(recent);
    if (first.length > 0) out.push({ id: 'recent', title: recentTitle, items: first });
    for (const s of sections) {
      // Rows already shown (a recent item) do not count against the limit.
      const items = once(s.items.filter((i) => !seen.has(i.id)).slice(0, emptyLimit));
      if (items.length > 0) out.push({ ...s, items });
    }
    return out;
  }
  for (const s of sections) {
    const items = once(filterPaletteItems(s.items, q));
    if (items.length > 0) out.push({ ...s, items });
  }
  for (const s of found) {
    const items = once(s.items);
    if (items.length > 0) out.push({ ...s, items });
  }
  return out;
}

export const paletteRowCount = (sections: readonly PaletteSection[]): number => sections.reduce((n, s) => n + s.items.length, 0);

export type SearchStatus = 'idle' | 'loading' | 'ready' | 'error';
export type PaletteSearchState = { status: SearchStatus; query: string; sections: PaletteSection[]; error?: { code: 'search-failed'; message: string } };

export type PaletteSearch = {
  /** Sets the query; an empty query resets to idle at once, otherwise the search starts after the debounce. */
  setQuery(query: string): void;
  getState(): PaletteSearchState;
  subscribe(listener: () => void): () => void;
  dispose(): void;
};

type Timers = { setTimer: (fn: () => void, ms: number) => unknown; clearTimer: (h: unknown) => void };

/**
 * createPaletteSearch runs `search(query, signal)` for the typed query. It waits `debounceMs` after the last key, aborts the
 * request a newer query replaced, and drops an answer that arrives for a query that is no longer current, so a slow answer
 * for "ab" never overwrites the answer for "abc". A throw or rejection sets state `error` with the stable code search-failed.
 */
export function createPaletteSearch({
  search,
  debounceMs = 150,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
}: { search: (query: string, signal: AbortSignal) => Promise<readonly PaletteSection[]>; debounceMs?: number } & Partial<Timers>): PaletteSearch {
  let state: PaletteSearchState = { status: 'idle', query: '', sections: [] };
  let timer: unknown;
  let controller: AbortController | undefined;
  let alive = true;
  const listeners = new Set<() => void>();
  const set = (next: PaletteSearchState) => {
    state = next;
    for (const l of [...listeners]) l();
  };
  const cancel = () => {
    if (timer !== undefined) clearTimer(timer);
    timer = undefined;
    controller?.abort();
    controller = undefined;
  };

  return {
    setQuery(raw) {
      if (!alive) return;
      const query = raw.trim();
      cancel();
      if (query === '') return set({ status: 'idle', query: '', sections: [] });
      // Keep the rows of the last answer while the next one loads, so the list does not flash empty on every key.
      set({ status: 'loading', query, sections: state.sections });
      timer = setTimer(async () => {
        timer = undefined;
        const own = new AbortController();
        controller = own;
        let sections: readonly PaletteSection[];
        try {
          sections = await search(query, own.signal);
        } catch (cause) {
          if (!alive || own.signal.aborted || state.query !== query) return;
          return set({ status: 'error', query, sections: [], error: { code: 'search-failed', message: cause instanceof Error ? cause.message : String(cause) } });
        }
        if (!alive || own.signal.aborted || state.query !== query) return;
        set({ status: 'ready', query, sections: [...sections] });
      }, debounceMs);
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      alive = false;
      cancel();
      listeners.clear();
    },
  };
}

export type PaletteLabels = {
  /** The name of the palette dialog and of its input. */
  title: string;
  placeholder: string;
  searching: string;
  empty: string;
  error: (message: string) => string;
  results: (count: number) => string;
  close: string;
};
export const defaultPaletteLabels: PaletteLabels = {
  title: 'Command palette',
  placeholder: 'Search or run a command',
  searching: 'Searching',
  empty: 'No match',
  error: (message) => `Search failed: ${message}`,
  results: (count) => (count === 1 ? '1 result' : `${count} results`),
  close: 'Close',
};
