import type { PageWindow } from '@moabualruz/rice-ui-core/data';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

import { ActionButton } from '../aria/ActionButton';

// Pagination and LoadMore are the two ways through a cursor paged list (api/v1 pagination: an opaque next cursor, a total
// that is a number or unknown). Pagination replaces the rows with the previous or next page and says where the person is
// ("51 to 100, total: unknown" when the owner cannot count). LoadMore appends the next page below the rows and says when
// there is nothing more. Both stay inside their own region so a screen reader hears the status once.

const s = stylex.create({
  nav: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: t.sp5, paddingBlock: t.sp4, color: t.fg2 },
  status: { fontVariantNumeric: 'tabular-nums' },
  buttons: { display: 'flex', gap: t.sp4 },
  more: { display: 'grid', justifyItems: 'center', gap: t.sp3, paddingBlock: t.sp5 },
  end: { color: t.fg3, fontSize: t.fs1 },
  error: { color: t.danger, fontSize: t.fs1 },
});

export type PaginationLabels = { name: string; previous: string; next: string };
export const defaultPaginationLabels: PaginationLabels = { name: 'Pagination', previous: 'Previous page', next: 'Next page' };

export type PaginationProps = {
  /** From pageWindow in @moabualruz/rice-ui-core/data. */
  window: Pick<PageWindow, 'text' | 'hasPrevious' | 'hasNext'>;
  onPrevious: () => void;
  onNext: () => void;
  /** True while a page is loading: both buttons wait. */
  isLoading?: boolean;
  labels?: Partial<PaginationLabels>;
};

export function Pagination({ window: page, onPrevious, onNext, isLoading, labels }: PaginationProps) {
  const l = { ...defaultPaginationLabels, ...labels };
  return (
    <nav aria-label={l.name} {...stylex.props(s.nav)}>
      <span role="status" {...stylex.props(s.status)}>
        {page.text}
      </span>
      <span {...stylex.props(s.buttons)}>
        <ActionButton small isDisabled={!page.hasPrevious || isLoading} onPress={onPrevious}>
          {l.previous}
        </ActionButton>
        <ActionButton small isDisabled={!page.hasNext || isLoading} onPress={onNext}>
          {l.next}
        </ActionButton>
      </span>
    </nav>
  );
}

export type LoadMoreLabels = { loadMore: string; loading: string; allLoaded: string; retry: string };
export const defaultLoadMoreLabels: LoadMoreLabels = { loadMore: 'Load more', loading: 'Loading', allLoaded: 'All results loaded', retry: 'Try again' };

export type LoadMoreProps = {
  hasMore: boolean;
  isLoading?: boolean;
  onLoadMore: () => void;
  /** The text of a failed next-page load; the button then offers a retry. */
  error?: string;
  /** Loading state for the first page. */
  isInitialLoading?: boolean;
  hasLoadedSuccessfully?: boolean;
  /** Error from loading the first page. */
  initialError?: string;
  /** Retry the first page after an initial error. */
  onRetryInitial?: () => void;
  /** "50 of 4213 loaded", built by the product from its counts. */
  summary?: string;
  labels?: Partial<LoadMoreLabels>;
};

export function LoadMore({ hasMore, isLoading, onLoadMore, error, isInitialLoading, hasLoadedSuccessfully = true, initialError, onRetryInitial, summary, labels }: LoadMoreProps) {
  const l = { ...defaultLoadMoreLabels, ...labels };
  return (
    <div {...stylex.props(s.more)}>
      {summary ? <span {...stylex.props(s.end)}>{summary}</span> : null}
      {isInitialLoading ? (
        <span role="status" {...stylex.props(s.end)}>
          {l.loading}
        </span>
      ) : null}
      {initialError ? (
        <span role="alert" {...stylex.props(s.error)}>
          {initialError}
        </span>
      ) : null}
      {!isInitialLoading && initialError && onRetryInitial ? <ActionButton onPress={onRetryInitial}>{l.retry}</ActionButton> : null}
      {!isInitialLoading && !initialError && error ? (
        <span role="alert" {...stylex.props(s.error)}>
          {error}
        </span>
      ) : null}
      {!isInitialLoading &&
        !initialError &&
        (hasMore ? (
          <ActionButton isPending={isLoading} onPress={onLoadMore}>
            {error ? l.retry : isLoading ? l.loading : l.loadMore}
          </ActionButton>
        ) : hasLoadedSuccessfully ? (
          <span role="status" {...stylex.props(s.end)}>
            {l.allLoaded}
          </span>
        ) : null)}
    </div>
  );
}
