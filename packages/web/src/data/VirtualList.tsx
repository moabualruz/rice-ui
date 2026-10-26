import { useVirtualizer } from '@tanstack/react-virtual';
import { type ReactNode, useEffect, useRef, useState } from 'react';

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
  const focusWithinList = useRef(false);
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
    getItemKey: (index) => getItemKey(items[index] as T),
    overscan,
  });
  const virtualItems = virtualizer.getVirtualItems();

  useEffect(() => {
    const firstVisibleItem = virtualItems[0];
    const activeItemMissing = activeItemKey !== undefined && !items.some((item) => getItemKey(item) === activeItemKey);
    if (firstVisibleItem && (activeItemMissing || !virtualItems.some((row) => row.index === activeIndex))) {
      setActiveItemKey(getItemKey(items[firstVisibleItem.index] as T));
      if (focusWithinList.current) {
        requestAnimationFrame(() => scrollElement.current?.querySelector<HTMLElement>(`[data-index="${firstVisibleItem.index}"]`)?.focus());
      }
    }
  }, [activeIndex, activeItemKey, getItemKey, items, virtualItems]);

  return (
    <div
      ref={scrollElement}
      className={className}
      data-testid={testId}
      tabIndex={items.length === 0 ? 0 : -1}
      onFocusCapture={() => {
        focusWithinList.current = true;
      }}
      onBlurCapture={(event) => {
        const nextTarget = event.relatedTarget;
        if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
        if (nextTarget !== document.body) focusWithinList.current = false;
      }}
      style={{ height: '100%', minHeight: 24, overflow: 'auto' }}
    >
      <ul aria-label={accessibilityLabel} style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%', listStyle: 'none', margin: 0, padding: 0 }}>
        {virtualItems.map((virtualItem) => {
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
                const target = event.target;
                if (
                  event.defaultPrevented ||
                  (target instanceof Element &&
                    target.closest(
                      'a[href], button, input, select, textarea, [contenteditable]:not([contenteditable="false"]), [role="application"], [role="button"], [role="checkbox"], [role="combobox"], [role="grid"], [role="gridcell"], [role="listbox"], [role="menu"], [role="menubar"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [role="radio"], [role="radiogroup"], [role="scrollbar"], [role="searchbox"], [role="separator"][tabindex], [role="slider"], [role="spinbutton"], [role="switch"], [role="tab"], [role="tablist"], [role="textbox"], [role="toolbar"], [role="tree"], [role="treegrid"], [role="treeitem"]',
                    )) ||
                  (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')
                )
                  return;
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
