import { useCallback, useState } from 'react';
import { Platform, type ViewToken } from 'react-native';

// FlashList keeps recycled and pre-rendered rows mounted, and a screen reader reaches them before the visible ones (found in
// the DataTable work, ticket 01). The viewers hide the rows outside the viewable range, with one row of margin on each side so
// the reader can still move on and scroll the list; before FlashList reports, nothing is hidden.
export type ViewableRange = { first: number; last: number } | null;

export function useViewableRange() {
  const [range, setRange] = useState<ViewableRange>(null);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const indexes = viewableItems.map((v) => v.index).filter((n): n is number => typeof n === 'number');
    if (indexes.length === 0) return;
    const next = { first: Math.min(...indexes), last: Math.max(...indexes) };
    setRange((prev) => (prev && prev.first === next.first && prev.last === next.last ? prev : next));
  }, []);
  return { range, onViewableItemsChanged };
}

export const isHiddenRow = (range: ViewableRange, index: number) => range !== null && (index < range.first - 1 || index > range.last + 1);

/** The monospace family each platform ships; the web bundles JetBrains Mono, the apps use the system's. */
export const monoFamily = Platform.select({ android: 'monospace', default: 'Menlo' });
