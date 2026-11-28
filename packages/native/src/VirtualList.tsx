import { FlashList, type FlashListProps } from '@shopify/flash-list';
import type { ReactElement, ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { View, type ViewToken } from 'react-native';
import { LoadMore, type LoadMoreLabels } from './data/Pagination.tsx';

const viewability = { itemVisiblePercentThreshold: 1 };

export type VirtualListProps<T> = Omit<
  FlashListProps<T>,
  'data' | 'keyExtractor' | 'renderItem' | 'ListFooterComponent' | 'extraData' | 'onViewableItemsChanged' | 'viewabilityConfig'
> & {
  items: readonly T[];
  accessibilityLabel: string;
  getItemId: (item: T) => string;
  renderItem: (item: T, index: number) => ReactElement | null;
  hasNextPage: boolean;
  hasLoadedSuccessfully?: boolean;
  autoLoadNextPage?: boolean;
  isFetchingNextPage?: boolean;
  nextPageError?: string;
  onLoadNextPage: () => void;
  labels?: Partial<LoadMoreLabels>;
  footer?: ReactNode;
};

export function VirtualList<T>({
  items,
  accessibilityLabel,
  getItemId,
  renderItem,
  hasNextPage,
  hasLoadedSuccessfully = false,
  autoLoadNextPage = true,
  isFetchingNextPage = false,
  nextPageError,
  onLoadNextPage,
  labels,
  footer,
  ...props
}: VirtualListProps<T>) {
  const [range, setRange] = useState<{ first: number; last: number } | null>(null);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const indexes = viewableItems.map((item) => item.index).filter((index): index is number => typeof index === 'number');
    if (indexes.length === 0) return;
    const next = { first: Math.min(...indexes), last: Math.max(...indexes) };
    setRange((previous) => (previous && previous.first === next.first && previous.last === next.last ? previous : next));
  }, []);
  return (
    <FlashList
      {...props}
      accessibilityLabel={accessibilityLabel}
      data={[...items]}
      extraData={range}
      keyExtractor={getItemId}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={viewability}
      renderItem={({ item, index }) => {
        const hidden = range !== null && (index < range.first - 1 || index > range.last + 1);
        return (
          <View accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}>
            {renderItem(item, index)}
          </View>
        );
      }}
      onEndReached={() => {
        if (autoLoadNextPage && hasNextPage && !isFetchingNextPage && !nextPageError) onLoadNextPage();
      }}
      ListFooterComponent={
        <View>
          {footer}
          {hasNextPage || (hasLoadedSuccessfully && !nextPageError) ? (
            <LoadMore hasMore={hasNextPage} isLoading={isFetchingNextPage} onLoadMore={onLoadNextPage} error={nextPageError} labels={labels} />
          ) : null}
        </View>
      }
    />
  );
}

/**
 * @deprecated Renamed to VirtualList (one public name per component, docs/STANDARD.md). Kept because a product pins
 * PagedList; it is removed in the next major version.
 */
export const PagedList = VirtualList;
/** @deprecated Renamed to VirtualListProps. */
export type PagedListProps<T> = VirtualListProps<T>;
