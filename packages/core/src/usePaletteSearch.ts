import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

import { createPaletteSearch, type PaletteSearchState, type PaletteSection } from './palette.js';

const idle: PaletteSearchState = { status: 'idle', query: '', sections: [] };

/**
 * usePaletteSearch runs createPaletteSearch for the query on the screen. `search` may be a new function on every render:
 * the running search and its rows stay, and the newest function answers the next query. Without `search` it is idle.
 * When the scope of the search changes, for example another team, give the palette a new `key`: rows found before stay otherwise.
 */
export function usePaletteSearch(
  query: string,
  search: ((query: string, signal: AbortSignal) => Promise<readonly PaletteSection[]>) | undefined,
  debounceMs?: number,
): PaletteSearchState {
  const latest = useRef(search);
  useEffect(() => {
    latest.current = search;
  });
  const searches = search !== undefined;
  const engine = useMemo(
    () => (searches ? createPaletteSearch({ search: async (q, signal) => (await latest.current?.(q, signal)) ?? [], debounceMs }) : null),
    [searches, debounceMs],
  );
  useEffect(() => {
    engine?.setQuery(query);
  }, [engine, query]);
  // An empty query stops the timer and the request. dispose would end the engine for good, and StrictMode runs this
  // cleanup once before the first use.
  useEffect(() => () => engine?.setQuery(''), [engine]);
  const state = useSyncExternalStore(
    (listener) => engine?.subscribe(listener) ?? (() => {}),
    () => engine?.getState() ?? idle,
    () => idle,
  );
  // The engine hears of a new query only after the render that shows it. Until then the answer is "loading", not the state
  // of the last query, or the palette would say "No match" for a search that has not begun.
  const typed = query.trim();
  return useMemo(() => {
    if (!searches || typed === '') return idle;
    return state.query === typed ? state : { status: 'loading', query: typed, sections: state.sections };
  }, [searches, typed, state]);
}
