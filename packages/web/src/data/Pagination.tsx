import { defaultLoadMoreLabels, defaultPaginationLabels, type LoadMoreProps, type PaginationProps } from '@moabualruz/rice-ui-core/contracts';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useCallback, useLayoutEffect, useRef } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { IconGlyph } from '../ui/Icon';

// Pagination and LoadMore are the two ways through a cursor paged list (api/v1 pagination: an opaque next cursor, a total
// that is a number or unknown). Pagination replaces the rows with the previous or next page and says where the person is
// ("51 to 100, total: unknown" when the owner cannot count). LoadMore appends the next page below the rows and says when
// there is nothing more. Both stay inside their own region so a screen reader hears the status once.

const s = stylex.create({
  nav: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: t.sp5,
    paddingBlock: t.sp4,
    borderBlockStartWidth: '1px',
    borderBlockStartStyle: 'solid',
    borderBlockStartColor: t.border,
    color: t.fg2,
  },
  status: { fontVariantNumeric: 'tabular-nums' },
  buttons: { display: 'flex', gap: t.sp4 },
  more: { display: 'grid', justifyItems: 'center', gap: t.sp3, paddingBlock: t.sp5 },
  end: { color: t.fg3, fontSize: t.fs1 },
  error: { color: t.danger, fontSize: t.fs1 },
});

// Pagination and LoadMore take the shared contracts from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { LoadMoreLabels, LoadMoreProps, PaginationLabels, PaginationProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultLoadMoreLabels, defaultPaginationLabels };

export function Pagination({ window: page, onPrevious, onNext, isLoading, labels }: PaginationProps) {
  const l = useLabels('pagination', labels);
  return (
    <nav aria-label={l.name} {...stylex.props(s.nav)}>
      <span role="status" {...stylex.props(s.status)}>
        {page.text}
      </span>
      <span {...stylex.props(s.buttons)}>
        <ActionButton small isDisabled={!page.hasPrevious || isLoading} onPress={onPrevious}>
          <IconGlyph name="previous" size={14} />
          {l.previous}
        </ActionButton>
        <ActionButton small isDisabled={!page.hasNext || isLoading} onPress={onNext}>
          {l.next}
          <IconGlyph name="next" size={14} />
        </ActionButton>
      </span>
    </nav>
  );
}

export function LoadMore(props: LoadMoreProps) {
  return <LoadMoreFooter {...props} />;
}

export function LoadMoreFooter({
  hasMore,
  isLoading,
  onLoadMore,
  error,
  isInitialLoading,
  hasLoadedSuccessfully = true,
  initialError,
  onRetryInitial,
  summary,
  labels,
  focusNext,
}: LoadMoreProps & { focusNext?: (end: HTMLElement | null) => void }) {
  const l = { ...defaultLoadMoreLabels, ...labels };
  const end = useRef<HTMLSpanElement>(null);
  const restore = useRef(false);
  // Ref cleanup runs before removal, while the button can still be the active element.
  const button = useCallback((node: HTMLButtonElement | null) => {
    if (node)
      return () => {
        restore.current = node.ownerDocument.activeElement === node;
      };
  }, []);
  useLayoutEffect(() => {
    if (restore.current) {
      if (focusNext) focusNext(end.current);
      else end.current?.focus();
    }
    restore.current = false;
  });
  if (focusNext && !hasMore && !error && !hasLoadedSuccessfully) return null;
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
        (hasMore || error ? (
          <ActionButton ref={button} isPending={isLoading} onPress={onLoadMore}>
            {error ? l.retry : isLoading ? l.loading : l.loadMore}
          </ActionButton>
        ) : hasLoadedSuccessfully ? (
          <span ref={end} role="status" tabIndex={-1} {...stylex.props(s.end)}>
            {l.allLoaded}
          </span>
        ) : null)}
    </div>
  );
}
