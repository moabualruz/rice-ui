import { type DependencyList, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { ApiError, type ApiErrorObject } from './client.js';
import { type ApiProblem, normalizeProblem } from './problem.js';
import { type Session, type SessionSnapshot, sessionBlocked } from './session.js';

const noSession: SessionSnapshot = { state: 'anonymous', revision: 0, epoch: 0 };
const noSubscription = () => () => undefined;
const noSnapshot = () => noSession;

export function useSessionSnapshot(session?: Session): SessionSnapshot {
  return useSyncExternalStore(session?.subscribe ?? noSubscription, session?.getSnapshot ?? noSnapshot, session?.getSnapshot ?? noSnapshot);
}

export const FIRST_RETRY_DELAY_MS = 500;
export const MAX_RETRY_DELAY_MS = 30_000;

export function withRetryHint(backoffDelayMs: number, error: unknown, maxRetryDelayMs = MAX_RETRY_DELAY_MS): number {
  const retryAfterMs =
    typeof error === 'object' && error !== null && 'retryAfterMs' in error && typeof error.retryAfterMs === 'number' && Number.isFinite(error.retryAfterMs)
      ? error.retryAfterMs
      : 0;
  return Math.max(backoffDelayMs, Math.min(Math.max(0, retryAfterMs), maxRetryDelayMs));
}

export type LoadOptions = {
  session?: Session;
  // isRetryable decides whether a failure is worth an automatic retry with backoff. The default retries
  // network failures (TypeError) and errors carrying an HTTP status of 408, 429 or 5xx (see ApiError).
  isRetryable?: (error: unknown) => boolean;
  firstRetryDelayMs?: number;
  maxRetryDelayMs?: number;
};

// LoadError is a failed load as data: what a product shows (message, code, correlation id) and what it decides on
// (class, retryable). It is built from whatever load rejected with. An ApiError fills status and retry hints, then
// either normalized problem details or a legacy api/v1 error object; any other error has the message only.
// retryable is the retry decision the hook applied: true while it retries on its own, false when the failure stays
// until the query changes. retryAfterMs is the server's Retry-After hint.
export type LoadError = {
  message: string;
  retryable: boolean;
  status?: number;
  class?: string;
  code?: string;
  correlationId?: string;
  retryAfterMs?: number;
  details?: ApiErrorObject;
  problem?: ApiProblem;
};

// toLoadError reads a rejection without trusting its shape: only the fields of the expected types are taken.
export function toLoadError(error: unknown, retryable: boolean): LoadError {
  const out: LoadError = { message: error instanceof Error ? error.message : String(error), retryable };
  if (typeof error !== 'object' || error === null) return out;
  const e = error as { status?: unknown; retryAfterMs?: unknown; error?: unknown; problem?: unknown };
  if (typeof e.status === 'number') out.status = e.status;
  if (typeof e.retryAfterMs === 'number') out.retryAfterMs = e.retryAfterMs;
  const problem = normalizeProblem(e.problem);
  if (problem) {
    out.problem = problem;
    if (problem.code !== undefined) out.code = problem.code;
    if (problem.correlationId !== undefined) out.correlationId = problem.correlationId;
  }
  const details = e.error as ApiErrorObject | undefined;
  if (typeof details === 'object' && details !== null && typeof details.code === 'string') {
    out.details = details;
    out.class = details.class;
    out.code = details.code;
    if (details.correlationId !== undefined) out.correlationId = details.correlationId;
  }
  return out;
}

// isRetryableLoadError is the default retry rule. An error that sets retryable (an ApiError carries the server's
// retry.retryable) is retried or not by that word, whatever its status. Otherwise network failures, a request
// timeout (a DOMException named TimeoutError, like a 408), 408, 429 and 5xx are retryable.
export function isRetryableLoadError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (!(error instanceof Error)) return false;
  if ('retryable' in error && typeof error.retryable === 'boolean') return error.retryable;
  if (error.name === 'TimeoutError') return true;
  // expo/fetch reports a lost network as a plain Error, not as a TypeError.
  if (!('status' in error) && /^fetch failed: (?!.*(abort|cancel))/i.test(error.message)) return true;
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
// failure stays in error until deps change. error is the failure as text (unchanged since 0.1.0); loadError is the
// same failure as data (code, class, correlation id, retryable), null while there is none.
export function useLoad<T>(
  load: () => Promise<T> | undefined,
  deps: DependencyList,
  keep = false,
  queryDeps: DependencyList = deps,
  options: LoadOptions = {},
): { data: T | null; error: string | null; loadError: LoadError | null; stale?: boolean } {
  const { session, isRetryable = isRetryableLoadError, firstRetryDelayMs = FIRST_RETRY_DELAY_MS, maxRetryDelayMs = MAX_RETRY_DELAY_MS } = options;
  const snapshot = useSessionSnapshot(session);
  const blocked = sessionBlocked(session);
  const authenticatedRevision = snapshot.state === 'authenticated' ? snapshot.revision : -1;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [retry, setRetry] = useState(0);
  const retryDelay = useRef(firstRetryDelayMs);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(false);
  const asked = useRef(0); // requests started
  const shown = useRef(0); // the request whose answer is on screen
  const dataSession = useRef<{ session: Session; revision: number } | undefined>(undefined);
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
    if (sessionBlocked(session)) {
      clearTimeout(retryTimer.current);
      return;
    }
    const requestSession = session?.getSnapshot().revision;
    const requestQuery = queryVersion.current;
    const n = ++asked.current;
    retryTimer.current = undefined;
    if (!keep || (session && (dataSession.current?.session !== session || dataSession.current.revision !== requestSession))) setData(null);
    setError(null);
    setLoadError(null);
    const request = load();
    if (!request) return;
    request
      .then((answer) => {
        if (!mounted.current || requestQuery !== queryVersion.current || sessionBlocked(session) || requestSession !== session?.getSnapshot().revision) return;
        if (!(n === asked.current || (keep && n > shown.current))) return;
        if (n === asked.current) retryDelay.current = firstRetryDelayMs;
        shown.current = n;
        dataSession.current = session ? { session, revision: session.getSnapshot().revision } : undefined;
        setData(answer);
      })
      .catch((e) => {
        if (!mounted.current || requestQuery !== queryVersion.current || n !== asked.current) return;
        const retryable = !sessionBlocked(session) && isRetryable(e);
        setError(String(e));
        setLoadError(toLoadError(e, retryable));
        if (!retryable) return;
        // A server that says when to come back (Retry-After on a 429 or 503) is honored, up to the same cap
        // as the backoff, and never earlier than the backoff itself.
        const delay = withRetryHint(retryDelay.current, e, maxRetryDelayMs);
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
  }, [...deps, ...queryDeps, retry, session, authenticatedRevision]);

  const failure = snapshot.failure;
  const sessionError = blocked && failure ? new ApiError(failure.status, failure.body, failure.message ?? `request failed: ${failure.status}`) : undefined;
  const sameSession = !session || (dataSession.current?.session === session && (blocked || dataSession.current.revision === snapshot.revision));
  const result = {
    data: sameQuery && sameSession ? data : null,
    error: sameQuery ? (sessionError ? String(sessionError) : error) : null,
    loadError: sameQuery ? (sessionError ? toLoadError(sessionError, false) : loadError) : null,
  };
  return session ? { ...result, stale: result.data !== null && (blocked || error !== null || snapshot.state !== 'authenticated') } : result;
}
