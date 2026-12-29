// The LoadMore contract: the one props type the web (packages/web/src/data/Pagination.tsx) and native
// (packages/native/src/data/Pagination.tsx) renderers both take, and its English copy defaults (docs/STANDARD.md).

export type LoadMoreLabels = { loadMore: string; loading: string; allLoaded: string; retry: string };
export const defaultLoadMoreLabels: LoadMoreLabels = { loadMore: 'Load more', loading: 'Loading', allLoaded: 'All results loaded', retry: 'Try again' };

export type LoadMoreProps = {
  /** On web, the end message receives focus when it replaces the focused button. */
  hasMore: boolean;
  isLoading?: boolean;
  onLoadMore: () => void;
  /** The text of a failed next-page load; the button then offers a retry. */
  error?: string;
  /** Web only: loading state for the first page. Ignored on native. */
  isInitialLoading?: boolean;
  /** Web only: false hides "All results loaded" when nothing loaded yet. Ignored on native. */
  hasLoadedSuccessfully?: boolean;
  /** Web only: error from loading the first page. Ignored on native. */
  initialError?: string;
  /** Web only: retry the first page after an initial error. Ignored on native. */
  onRetryInitial?: () => void;
  /** "50 of 4213 loaded", built by the product from its counts. */
  summary?: string;
  labels?: Partial<LoadMoreLabels>;
};
