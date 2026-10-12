import { type DependencyList, useEffect, useRef, useState } from 'react';

const FIRST_RETRY_DELAY_MS = 500;
const MAX_RETRY_DELAY_MS = 30_000;

export type LoadOptions = {
  // isRetryable decides whether a failure is worth an automatic retry with backoff. The default retries
  // network failures (TypeError) and errors carrying an HTTP status of 408, 429 or 5xx (see ApiError).
  isRetryable?: (error: unknown) => boolean;
  firstRetryDelayMs?: number;
  maxRetryDelayMs?: number;
};

// isRetryableLoadError is the default retry rule. An error that sets retryable to false is never retried.
// A request timeout (a DOMException named TimeoutError) is retryable like a 408.
export function isRetryableLoadError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (!(error instanceof Error)) return false;
  if (error.name === 'TimeoutError') return true;
  if ('retryable' in error && error.retryable === false) return false;
  const status = 'status' in error && typeof error.status === 'number' ? error.status : 0;
  return status === 408 || status === 429 || status >= 500;
}

// useLoad runs load whenever deps change. Without keep it shows only the latest request's answer (a
// slow reply for an old id or scope never lands) and the loading state until it arrives. keep is for
// live refreshes of the same query: the previous data stays on screen while a refetch is in flight,
// and any answer newer than the one shown replaces it, so refetches faster than answers (a busy stream)
// never starve the view; an answer older than the one shown is still dropped. load returning undefined
// skips the fetch (nothing to load yet). queryDeps separates query identity from reload dependencies;
// by default every dependency change replaces the query and clears its data. A retryable failure is
// retried automatically with exponential backoff until it succeeds or the query changes; any other
// failure stays in error until deps change.
export function useLoad<T>(load: () => Promise<T> | undefined, deps: DependencyList, keep = false, queryDeps: DependencyList = deps, options: LoadOptions = {}) {
  const { isRetryable = isRetryableLoadError, firstRetryDelayMs = FIRST_RETRY_DELAY_MS, maxRetryDelayMs = MAX_RETRY_DELAY_MS } = options;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const retryDelay = useRef(firstRetryDelayMs);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(false);
  const asked = useRef(0); // requests started
  const shown = useRef(0); // the request whose answer is on screen
  const currentQuery = useRef(queryDeps.slice());
  const queryVersion = useRef(0);
  const sameQuery = currentQuery.current.length === queryDeps.length && currentQuery.current.every((dep, i) => Object.is(dep, queryDeps[i]));

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the caller's deps and queryDeps are the dependency list by contract
  useEffect(() => {
    if (!sameQuery) {
      currentQuery.current = queryDeps.slice();
      queryVersion.current++;
      retryDelay.current = firstRetryDelayMs;
      setData(null);
    }
    const requestQuery = queryVersion.current;
    const n = ++asked.current;
    retryTimer.current = undefined;
    if (!keep) setData(null);
    setError(null);
    const request = load();
    if (!request) return;
    request
      .then((answer) => {
        if (!mounted.current || requestQuery !== queryVersion.current) return;
        if (!(n === asked.current || (keep && n > shown.current))) return;
        if (n === asked.current) retryDelay.current = firstRetryDelayMs;
        shown.current = n;
        setData(answer);
      })
      .catch((e) => {
        if (!mounted.current || requestQuery !== queryVersion.current || n !== asked.current) return;
        setError(String(e));
        if (!isRetryable(e)) return;
        // A server that says when to come back (Retry-After on a 429 or 503) is honored, up to the same cap
        // as the backoff, and never earlier than the backoff itself.
        const hinted = 'retryAfterMs' in e && typeof e.retryAfterMs === 'number' ? Math.min(e.retryAfterMs, maxRetryDelayMs) : 0;
        const delay = Math.max(retryDelay.current, hinted);
        retryDelay.current = Math.min(retryDelay.current * 2, maxRetryDelayMs);
        retryTimer.current = setTimeout(() => {
          retryTimer.current = undefined;
          if (!mounted.current || requestQuery !== queryVersion.current || n !== asked.current) return;
          setRetry((value) => value + 1);
        }, delay);
      });
    return () => {
      clearTimeout(retryTimer.current);
    };
  }, [...deps, ...queryDeps, retry]);

  return { data: sameQuery ? data : null, error: sameQuery ? error : null };
}
