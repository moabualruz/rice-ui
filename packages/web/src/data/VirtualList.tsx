import { observeElementRect, useVirtualizer } from '@tanstack/react-virtual';
import { type ReactNode, useRef, useState } from 'react';

export type VirtualListProps<T> = {
  items: readonly T[];
  getItemKey: (item: T) => string;
  renderItem: (item: T, index: number) => ReactNode;
  accessibilityLabel: string;
  estimateSize?: number;
  initialRect?: { width: number; height: number };
  overscan?: number;
  className?: string;
  testId?: string;
};

export function VirtualList<T>({ items, getItemKey, renderItem, accessibilityLabel, estimateSize = 48, initialRect, overscan = 5, className, testId }: VirtualListProps<T>) {
  const scrollElement = useRef<HTMLDivElement>(null);
  const [activeItemKey, setActiveItemKey] = useState<string>();
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => getItemKey(item) === activeItemKey),
  );
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollElement.current,
    estimateSize: () => estimateSize,
    initialRect,
    observeElementRect: (instance, callback) => observeElementRect(instance, (rect) => callback(rect.height === 0 ? (initialRect ?? rect) : rect)),
    getItemKey: (index) => getItemKey(items[index] as T),
    overscan,
  });

  return (
    <div
      ref={scrollElement}
      className={className}
      data-testid={testId}
      tabIndex={items.length === 0 ? 0 : -1}
      onScroll={() => {
        const window = virtualizer.getVirtualItems();
        if (window.length > 0 && !window.some((row) => row.index === activeIndex)) setActiveItemKey(getItemKey(items[window[0].index] as T));
      }}
      style={{ height: '100%', overflow: 'auto' }}
    >
      <ul aria-label={accessibilityLabel} style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%', listStyle: 'none', margin: 0, padding: 0 }}>
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const item = items[virtualItem.index] as T;
          return (
            <li
              key={virtualItem.key}
              data-index={virtualItem.index}
              ref={virtualizer.measureElement}
              aria-posinset={virtualItem.index + 1}
              aria-setsize={items.length}
              tabIndex={virtualItem.index === activeIndex ? 0 : -1}
              onFocus={() => setActiveItemKey(getItemKey(item))}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
                event.preventDefault();
                const next = Math.max(0, Math.min(items.length - 1, virtualItem.index + (event.key === 'ArrowDown' ? 1 : -1)));
                setActiveItemKey(getItemKey(items[next] as T));
                virtualizer.scrollToIndex(next);
                requestAnimationFrame(() => scrollElement.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus());
              }}
              style={{ position: 'absolute', insetBlockStart: 0, insetInlineStart: 0, width: '100%', transform: `translateY(${virtualItem.start}px)` }}
            >
              {renderItem(item, virtualItem.index)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
