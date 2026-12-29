import { type InfiniteData, type QueryKey, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { ApiError } from './client.js';
import { type Session, sessionBlocked } from './session.js';
import { FIRST_RETRY_DELAY_MS, isRetryableLoadError, MAX_RETRY_DELAY_MS, useSessionSnapshot, withRetryHint } from './useLoad.js';

export type CursorPage<T> = { items: T[]; next_page_token: string };
export type PageRequest = {
  page_size: number;
  page_token?: string;
  filter?: string;
  order_by?: string;
  signal: AbortSignal;
};

export type PagedQueryOptions<T> = {
  origin: string;
  principal: string;
  scope: string;
  resource: string;
  fetchPage: (request: PageRequest) => Promise<CursorPage<T>>;
  getItemId: (item: T) => string;
  pageSize?: number;
  filter?: string;
  orderBy?: string;
  session?: Session;
  retainedPages?: number;
};

const sessionIds = new WeakMap<Session, number>();
const recoveredCursorErrors = new WeakSet<Error>();
class CursorCycleError extends Error {}
const cursorsByFetch = new WeakMap<AbortSignal, Set<string | undefined>>();
// Observers share the cached query. Evicting row pages must not evict its cursor history.
const cursorsByQuery = new WeakMap<object, Set<string | undefined>>();
let nextSessionId = 0;
const sessionIdentity = (session?: Session) => {
  if (!session) return 0;
  let id = sessionIds.get(session);
  if (id === undefined) {
    id = ++nextSessionId;
    sessionIds.set(session, id);
  }
  return id;
};

export const boundedPageSize = (size = 50) => {
  if (!Number.isInteger(size) || size < 0) throw new RangeError('pageSize must be a non-negative integer');
  return Math.min(size || 50, 200);
};

function isInvalidPageToken(error: unknown): error is ApiError {
  return error instanceof ApiError && (error.problem?.code === 'invalid-page-token' || error.error?.code === 'invalid-page-token');
}

function pagedQueryKey(
  input: Pick<PagedQueryOptions<unknown>, 'origin' | 'principal' | 'scope' | 'resource' | 'filter' | 'orderBy'> & {
    pageSize: number;
    sessionId: number;
    authEpoch: number;
    authRevision: number;
  },
): QueryKey {
  return [
    'rice-page',
    input.resource,
    input.origin,
    input.principal,
    input.sessionId,
    input.authEpoch,
    input.authRevision,
    input.scope,
    input.pageSize,
    input.filter ?? '',
    input.orderBy ?? '',
  ];
}

export function usePagedQuery<T>(options: PagedQueryOptions<T>) {
  const { origin, principal, scope, resource, fetchPage, session } = options;
  const pageSize = boundedPageSize(options.pageSize);
  const retainedPages = options.retainedPages ?? 10;
  if (!Number.isInteger(retainedPages) || retainedPages < 1) throw new RangeError('retainedPages must be a positive integer');
  const snapshot = useSessionSnapshot(session);
  const sessionId = sessionIdentity(session);
  const queryClient = useQueryClient();
  const queryKey = useMemo(
    () =>
      pagedQueryKey({
        origin,
        principal,
        scope,
        resource,
        pageSize,
        filter: options.filter,
        orderBy: options.orderBy,
        sessionId,
        authEpoch: snapshot.epoch,
        authRevision: snapshot.revision,
      }),
    [origin, principal, scope, resource, pageSize, options.filter, options.orderBy, sessionId, snapshot.epoch, snapshot.revision],
  );
  const previousKey = useRef<QueryKey | undefined>(undefined);
  useEffect(() => {
    const previous = previousKey.current;
    previousKey.current = queryKey;
    if (previous && JSON.stringify(previous) !== JSON.stringify(queryKey)) {
      queueMicrotask(() => {
        const previousQuery = queryClient.getQueryCache().find({ queryKey: previous, exact: true });
        if (previousQuery?.getObserversCount()) return;
        void queryClient.cancelQueries({ queryKey: previous, exact: true }).then(() => {
          if (!queryClient.getQueryCache().find({ queryKey: previous, exact: true })?.getObserversCount()) {
            queryClient.removeQueries({ queryKey: previous, exact: true });
          }
        });
      });
    }
  }, [queryClient, queryKey]);

  const nextPagePending = useRef(false);
  const query = useInfiniteQuery({
    queryKey,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) => {
      if (session && session.getSnapshot().state !== 'authenticated') throw new ApiError(401, undefined, 'Session is not authenticated.');
      // A refetch rebuilds its own chain under one signal. Only an append extends the retained chain.
      const cached = queryClient.getQueryCache().find<PagedQueryData<T>>({ queryKey, exact: true });
      const state = cached?.state;
      const append = state?.fetchMeta?.fetchMore?.direction === 'forward';
      let cursors = cursorsByFetch.get(signal);
      if (!cursors) {
        if (append && state?.error instanceof CursorCycleError) throw state.error;
        cursors = (append && cached && cursorsByQuery.get(cached)) || new Set(append ? state?.data?.pageParams : undefined);
        cursorsByFetch.set(signal, cursors);
      }
      const page = await fetchPage({
        page_size: pageSize,
        ...(pageParam ? { page_token: pageParam } : {}),
        ...(options.filter ? { filter: options.filter } : {}),
        ...(options.orderBy ? { order_by: options.orderBy } : {}),
        signal,
      });
      if (signal.aborted) return page;
      if (page.next_page_token && (page.next_page_token === pageParam || cursors.has(page.next_page_token))) throw new CursorCycleError('Repeated pagination cursor.');
      cursors.add(pageParam);
      // Keep the old history until a multi-page refetch has rebuilt the entire retained window.
      if (cached && (append || !page.next_page_token || cursors.size >= (state?.data?.pages.length ?? 1))) cursorsByQuery.set(cached, cursors);
      return page;
    },
    getNextPageParam: (page) => page.next_page_token || undefined,
    maxPages: retainedPages,
    placeholderData: () => undefined,
    enabled: !session || snapshot.state === 'authenticated',
    retry: (failureCount, error) => failureCount < 2 && isRetryableLoadError(error) && ![401, 403].includes((error as { status?: number }).status ?? 0),
    retryDelay: (failureCount, error) => withRetryHint(Math.min(FIRST_RETRY_DELAY_MS * 2 ** failureCount, MAX_RETRY_DELAY_MS), error),
  });
  useEffect(() => {
    const firstPageParam = query.data?.pageParams[0];
    const failedCursor = query.isFetchNextPageError || firstPageParam !== undefined;
    if (!isInvalidPageToken(query.error) || !failedCursor || recoveredCursorErrors.has(query.error)) return;
    recoveredCursorErrors.add(query.error);
    void queryClient.resetQueries({ queryKey, exact: true }, { cancelRefetch: true, throwOnError: false });
  }, [queryClient, query.data?.pageParams, query.error, query.isFetchNextPageError, queryKey]);
  const failure = snapshot.failure;
  const sessionError = sessionBlocked(session) && failure ? new ApiError(failure.status, failure.body, failure.message ?? `request failed: ${failure.status}`) : undefined;
  const items = useMemo(() => {
    const pages = query.data?.pages ?? [];
    const seen = new Set<string>();
    const rows: T[] = [];
    for (const page of pages)
      for (const item of page.items) {
        const id = options.getItemId(item);
        if (!seen.has(id)) {
          rows.push(item);
          seen.add(id);
        }
      }
    return rows;
  }, [options.getItemId, query.data]);
  const hasNextPage = query.hasNextPage && !(query.error instanceof CursorCycleError);
  const loadNextPage = async () => {
    if (!hasNextPage || nextPagePending.current) return undefined;
    if (queryClient.isFetching({ queryKey, exact: true }) > 0 && query.isFetchingNextPage) return undefined;
    nextPagePending.current = true;
    try {
      if (queryClient.isFetching({ queryKey, exact: true }) > 0) {
        const refreshed = await query.refetch({ cancelRefetch: false });
        if (refreshed.isError) return undefined;
      }
      // A later click must not append to a chain whose refresh failed. Failed appends can still retry.
      const state = queryClient.getQueryState(queryKey);
      if (state?.status === 'error' && state.fetchMeta?.fetchMore?.direction !== 'forward') return undefined;
      const data = queryClient.getQueryData<PagedQueryData<T>>(queryKey);
      if (!data?.pages.at(-1)?.next_page_token) return undefined;
      return await query.fetchNextPage({ cancelRefetch: false });
    } finally {
      nextPagePending.current = false;
    }
  };
  return {
    ...query,
    hasNextPage,
    ...(sessionError
      ? {
          status: 'error' as const,
          error: sessionError,
          isError: true,
          isPending: false,
          isLoading: false,
          isLoadingError: true,
          isRefetchError: false,
        }
      : {}),
    items,
    loadNextPage,
    pageSize,
    retainedPages,
  };
}

export async function invalidatePagedQueries(queryClient: ReturnType<typeof useQueryClient>, resource: string) {
  const queryKey = ['rice-page', resource];
  const restarted = new Set(
    queryClient
      .getQueryCache()
      .findAll({ queryKey })
      .filter((query) => {
        // Ordinary invalidation joins an in-flight first read, which can predate the change.
        if (query.state.data === undefined && query.state.fetchStatus !== 'idle') return true;
        const pageParams = (query.state.data as { pageParams?: unknown[] } | undefined)?.pageParams;
        return Array.isArray(pageParams) && pageParams.length > 0 && pageParams[0] !== undefined;
      }),
  );
  await Promise.all([...restarted].map((query) => queryClient.resetQueries({ queryKey: query.queryKey, exact: true }, { cancelRefetch: true, throwOnError: false })));
  await queryClient.invalidateQueries({ queryKey, predicate: (query) => !restarted.has(query) });
}

export async function clearPagedQueries(queryClient: ReturnType<typeof useQueryClient>, resource?: string) {
  const queryKey = resource ? ['rice-page', resource] : ['rice-page'];
  await queryClient.cancelQueries({ queryKey });
  // Reset every observed query so mounted observers drop their rows immediately; removal alone leaves them rendering stale data.
  // A revoked session disables its query, which TanStack counts as inactive while still observed. Removing it would orphan the
  // query: its later observer detach schedules a gc timer the cache can no longer cancel. Only unobserved queries are removed.
  const observed = (query: { getObserversCount(): number }) => query.getObserversCount() > 0;
  queryClient
    .getQueryCache()
    .findAll({ queryKey, predicate: observed })
    .forEach((query) => {
      query.reset();
    });
  queryClient.removeQueries({ queryKey, predicate: (query) => !observed(query) });
}

export type PagedQueryData<T> = InfiniteData<CursorPage<T>, string | undefined>;
