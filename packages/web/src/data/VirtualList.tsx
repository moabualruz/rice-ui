import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef, useState, type ReactNode } from 'react';

export type VirtualListProps<T> = {
  items: readonly T[];
  getItemKey: (item: T) => string;
  renderItem: (item: T, index: number) => ReactNode;
  accessibilityLabel: string;
  estimateSize?: number;
  overscan?: number;
  className?: string;
  testId?: string;
};

export function VirtualList<T>({
  items,
  getItemKey,
  renderItem,
  accessibilityLabel,
  estimateSize = 48,
  overscan = 5,
  className,
  testId,
}: VirtualListProps<T>) {
  const scrollElement = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollElement.current,
    estimateSize: () => estimateSize,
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
        if (window.length > 0 && !window.some((row) => row.index === activeIndex)) setActiveIndex(window[0].index);
      }}
      style={{ height: '100%', overflow: 'auto' }}
    >
      <div role="list" aria-label={accessibilityLabel} style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const item = items[virtualItem.index] as T;
          return (
            <div
              key={virtualItem.key}
              data-index={virtualItem.index}
              ref={virtualizer.measureElement}
              role="listitem"
              aria-posinset={virtualItem.index + 1}
              aria-setsize={items.length}
              tabIndex={virtualItem.index === activeIndex ? 0 : -1}
              onFocus={() => setActiveIndex(virtualItem.index)}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
                event.preventDefault();
                const next = Math.max(0, Math.min(items.length - 1, virtualItem.index + (event.key === 'ArrowDown' ? 1 : -1)));
                setActiveIndex(next);
                virtualizer.scrollToIndex(next);
                requestAnimationFrame(() => scrollElement.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus());
              }}
              style={{ position: 'absolute', insetBlockStart: 0, insetInlineStart: 0, width: '100%', transform: `translateY(${virtualItem.start}px)` }}
            >
              {renderItem(item, virtualItem.index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
