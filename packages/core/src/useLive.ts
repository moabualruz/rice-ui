import { type DependencyList, useCallback, useEffect, useRef, useState } from 'react';

import { type SseEvent, type SseFailure, type SseState, type SubscribeOptions, subscribe } from './sse.js';
import { type LoadError, type LoadOptions, useLoad, useSessionSnapshot } from './useLoad.js';

// Activity tells useLive whether the app or tab is in the foreground. Inactive means no stream and no
// polling; becoming active again reconnects (with Last-Event-ID) and refetches at once. Web passes
// visibilityActivity(); React Native passes an adapter over AppState; the default is always active.
export type Activity = {
  isActive(): boolean;
  subscribe(listener: () => void): () => void;
};

export const alwaysActive: Activity = { isActive: () => true, subscribe: () => () => undefined };

type VisibilityDocument = {
  visibilityState: string;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
};

// visibilityActivity follows the page visibility of a document (the global one by default).
export function visibilityActivity(doc: VisibilityDocument | undefined = (globalThis as { document?: VisibilityDocument }).document): Activity {
  if (!doc) return alwaysActive;
  return {
    isActive: () => doc.visibilityState !== 'hidden',
    subscribe(listener) {
      doc.addEventListener('visibilitychange', listener);
      return () => doc.removeEventListener('visibilitychange', listener);
    },
  };
}

export type LiveOptions = LoadOptions & {
  // url is the SSE endpoint. Without it the hook is a plain keep-alive useLoad (never live).
  url?: string;
  // stream configures the subscriber: getToken, fetch (expo/fetch on React Native), headers, backoff,
  // heartbeatTimeoutMs, credentials.
  stream?: Omit<SubscribeOptions, 'onEvent' | 'onStateChange' | 'onError' | 'lastEventId' | 'signal'>;
  // isRelevant filters events; by default every event refetches.
  isRelevant?: (event: SseEvent) => boolean;
  activity?: Activity;
  // polling: "auto" falls back to polling when the platform cannot stream (default), "always" never
  // streams, "never" stops any fallback polling and tries the stream again.
  polling?: 'auto' | 'always' | 'never';
  pollIntervalMs?: number;
};

export type LiveMode = 'stream' | 'poll' | 'paused' | 'idle';

export type LiveResult<T> = {
  data: T | null;
  error: string | null;
  // loadError is the failed load as data (code, class, correlation id, retryable); failure below is the stream's.
  loadError: LoadError | null;
  // stale is true whenever the data on screen may be behind the server: the stream is not open, the last
  // refetch failed, recovery after a pause or disconnection is pending, or the app is inactive.
  stale: boolean;
  mode: LiveMode;
  state: SseState | 'polling' | 'paused' | 'idle';
  failure: SseFailure | undefined;
  // refresh asks for a refetch now; it is coalesced like an event.
  refresh: () => void;
};

const DEFAULT_POLL_MS = 15_000;

// useLive keeps a useLoad query live: every relevant server event refetches it, with at most one refetch
// in flight (events that arrive meanwhile collapse into one more refetch afterwards). The previous data
// stays on screen during a refetch. The stream pauses while inactive and resumes with Last-Event-ID; when
// the platform cannot stream the hook polls instead.
export function useLive<T>(load: () => Promise<T> | undefined, deps: DependencyList, options: LiveOptions = {}): LiveResult<T> {
  const { url, stream, isRelevant, activity = alwaysActive, polling = 'auto', pollIntervalMs = DEFAULT_POLL_MS, ...loadOptions } = options;
  const session = options.session ?? stream?.session;
  const snapshot = useSessionSnapshot(session);
  const identityEpoch = snapshot.epoch;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const blocked = session !== undefined && snapshot.state !== 'authenticated';
  const [rev, setRev] = useState(0);
  const [failed, setFailed] = useState(false);
  const recovery = useRef(0);
  const [recovering, setRecovering] = useState(false);
  const [active, setActive] = useState(() => activity.isActive());
  const [state, setState] = useState<SseState>('connecting');
  const [failure, setFailure] = useState<SseFailure | undefined>();
  const [fallback, setFallback] = useState(false);
  const inflight = useRef<{ dirty: boolean } | undefined>(undefined);
  const loadRef = useRef(load);
  loadRef.current = load;
  const lastEventId = useRef<string | undefined>(undefined);
  const streamRef = useRef(stream);
  streamRef.current = stream;
  const relevantRef = useRef(isRelevant);
  relevantRef.current = isRelevant;

  const refresh = useCallback(() => {
    if (sessionRef.current && sessionRef.current.getSnapshot().state !== 'authenticated') return;
    if (inflight.current) inflight.current.dirty = true;
    else setRev((value) => value + 1);
  }, []);

  const fetcher = useCallback(() => {
    const current = sessionRef.current;
    const snapshot = current?.getSnapshot();
    inflight.current = undefined;
    if (snapshot && snapshot.state !== 'authenticated') return;
    const request = loadRef.current();
    if (!request) return request;
    // A replacement query owns its own pending refresh, even if the loader reuses a promise.
    const period = recovery.current;
    const flight = { dirty: false };
    inflight.current = flight;
    const finish = (failed: boolean) => {
      if (inflight.current !== flight || sessionRef.current !== current || current?.getSnapshot().revision !== snapshot?.revision) return;
      inflight.current = undefined;
      setFailed(failed);
      if (!failed && period === recovery.current) setRecovering(false);
      if (flight.dirty) setRev((value) => value + 1);
    };
    return request.then(
      (answer) => {
        finish(false);
        return answer;
      },
      (error: unknown) => {
        finish(true);
        throw error;
      },
    );
  }, []);

  const result = useLoad(fetcher, [...deps, rev], true, deps, { ...loadOptions, session });

  useEffect(() => {
    setActive(activity.isActive());
    return activity.subscribe(() => setActive(activity.isActive()));
  }, [activity]);

  // A new URL or session identity cannot resume the previous identity's stream position.
  // biome-ignore lint/correctness/useExhaustiveDependencies: these values are the stream identity being reset
  useEffect(() => {
    lastEventId.current = undefined;
    setFallback(false);
    setRecovering(false);
    setFailure(undefined);
    setState('connecting');
  }, [url, session, identityEpoch]);

  const wasInactive = useRef(false);
  const polls = polling === 'always' || (polling === 'auto' && fallback);
  useEffect(() => {
    if (blocked || (session && session.getSnapshot().epoch !== identityEpoch)) return;
    if (!active) {
      wasInactive.current = true;
      return;
    }
    const beginRecovery = () => {
      recovery.current++;
      setRecovering(true);
    };
    if (wasInactive.current) {
      if (url && !polls) beginRecovery();
      wasInactive.current = false;
      refresh();
    }
    if (!url) return;
    if (polls) {
      const timer = setInterval(refresh, pollIntervalMs);
      return () => clearInterval(timer);
    }
    setFallback(false);
    let reconnecting = false;
    const handle = subscribe(url, {
      ...streamRef.current,
      session,
      lastEventId: lastEventId.current,
      onEvent: (event) => {
        lastEventId.current = event.id ?? lastEventId.current;
        if (relevantRef.current?.(event) ?? true) refresh();
      },
      onStateChange: (next, why) => {
        setState(next);
        setFailure(why);
        if (next === 'reconnecting') reconnecting = true;
        if (next === 'open') {
          if (reconnecting) beginRecovery();
          reconnecting = false;
          refresh();
        }
        if (next === 'failed' && why?.reason === 'unsupported' && polling === 'auto') setFallback(true);
      },
    });
    return () => {
      if (handle.lastEventId !== undefined) lastEventId.current = handle.lastEventId;
      handle.close();
    };
  }, [url, active, blocked, session, identityEpoch, polls, polling, pollIntervalMs, refresh]);

  const mode: LiveMode = !url ? 'idle' : !active || blocked ? 'paused' : polls ? 'poll' : 'stream';
  const connection: LiveResult<T>['state'] = mode === 'idle' ? 'idle' : mode === 'paused' ? 'paused' : mode === 'poll' ? 'polling' : state;
  const hasData = result.data !== null;
  const behind = mode === 'stream' && (state !== 'open' || recovering);
  const stale = hasData && (result.stale || blocked || failed || result.error !== null || mode === 'paused' || behind);
  return { data: result.data, error: result.error, loadError: result.loadError, stale, mode, state: connection, failure, refresh };
}
