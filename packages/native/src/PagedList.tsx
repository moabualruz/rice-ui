import { FlashList, type FlashListProps } from '@shopify/flash-list';
import type { ReactElement, ReactNode } from 'react';
import { View } from 'react-native';
import { LoadMore, type LoadMoreLabels } from './data/Pagination.tsx';

export type PagedListProps<T> = Omit<FlashListProps<T>, 'data' | 'keyExtractor' | 'renderItem' | 'ListFooterComponent'> & {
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

export function PagedList<T>({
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
}: PagedListProps<T>) {
  return (
    <FlashList
      {...props}
      accessibilityLabel={accessibilityLabel}
      data={[...items]}
      keyExtractor={getItemId}
      renderItem={({ item, index }) => renderItem(item, index)}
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
