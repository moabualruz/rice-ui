import { defaultPaginationLabels, type PaginationProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { useTheme } from '../theme.tsx';

// Pagination and LoadMore are the two ways through a cursor paged list, as on the web: Pagination replaces the rows with
// the previous or next page and says where the person is; LoadMore appends the next page below the rows and says when there
// is nothing more. LoadMore is also the footer of DataTable, so a screen reader user reaches more rows with a button and
// does not depend on scrolling to the end.

// Pagination takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { PaginationLabels, PaginationProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultPaginationLabels };

export function Pagination({ window: page, onPrevious, onNext, isLoading, labels }: PaginationProps) {
  const t = useTheme();
  const l = useLabels('pagination', labels);
  // Inside an I18nProvider the provider's direction mirrors the row; outside one the app default (I18nManager) applies.
  const direction = useI18n().direction ?? 'inherit';
  return (
    <View accessibilityLabel={l.name} testID="pagination" style={{ direction, gap: t.sp4, paddingVertical: t.sp4 }}>
      <Text role="status" accessibilityLiveRegion="polite" style={{ color: t.fg2, fontSize: t.fs2 }}>
        {page.text}
      </Text>
      <View style={{ flexDirection: 'row', gap: t.sp4, flexWrap: 'wrap' }}>
        <Button disabled={!page.hasPrevious || isLoading} onPress={onPrevious}>
          {l.previous}
        </Button>
        <Button disabled={!page.hasNext || isLoading} onPress={onNext}>
          {l.next}
        </Button>
      </View>
    </View>
  );
}

export type LoadMoreLabels = { loadMore: string; loading: string; allLoaded: string; retry: string };
export const defaultLoadMoreLabels: LoadMoreLabels = { loadMore: 'Load more', loading: 'Loading', allLoaded: 'All results loaded', retry: 'Try again' };

export type LoadMoreProps = {
  hasMore: boolean;
  isLoading?: boolean;
  onLoadMore: () => void;
  /** The text of a failed load; the button then offers a retry. */
  error?: string;
  /** "50 of 4213 loaded", built by the product from its counts. */
  summary?: string;
  labels?: Partial<LoadMoreLabels>;
};

export function LoadMore({ hasMore, isLoading, onLoadMore, error, summary, labels }: LoadMoreProps) {
  const t = useTheme();
  const l = { ...defaultLoadMoreLabels, ...labels };
  return (
    <View testID="load-more" style={{ alignItems: 'center', gap: t.sp3, paddingVertical: t.sp5 }}>
      {summary ? <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{summary}</Text> : null}
      {error ? (
        <Text role="alert" style={{ color: t.danger, fontSize: t.fs1 }}>
          {error}
        </Text>
      ) : null}
      {hasMore ? (
        <Button disabled={isLoading} accessibilityState={{ busy: !!isLoading }} onPress={onLoadMore}>
          {error ? l.retry : isLoading ? l.loading : l.loadMore}
        </Button>
      ) : (
        <Text role="status" style={{ color: t.fg3, fontSize: t.fs1 }}>
          {l.allLoaded}
        </Text>
      )}
    </View>
  );
}
