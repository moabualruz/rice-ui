// A fetch-based Server-Sent Events subscriber. The browser EventSource cannot send an Authorization header
// and does not exist in React Native, so live updates go over a fetch stream instead: the same code runs in
// the web page, the Tauri webview and React Native (with an injected streaming fetch such as expo/fetch).
// Parser: eventsource-parser 4.1.1 (MIT, no dependencies, 96 kB unpacked on the registry, runtime agnostic:
// it takes strings and reports events, so it needs no DOM). Rejected: @microsoft/fetch-event-source 2.0.1
// (MIT, last published 2021, ties reconnects to page visibility and window timers), react-native-sse 1.2.1
// (MIT, last published 2024-03, XMLHttpRequest based, no Authorization-aware reconnect, not preferred by the
// spec).
import { createParser } from 'eventsource-parser';

import { bypassCache, parseApiErrorObject, parseRetryAfter } from './client.js';
import { invalidateResponse, retryUnauthorized, type Session, sessionBlocked } from './session.js';
import { MAX_TIMER_MS } from './timer.js';

export type SseEvent = {
  // id is the last event id the server has set at or before this event, if any.
  id: string | undefined;
  // event is the event type; "message" when the server sent none.
  event: string;
  data: string;
};

export type SseState = 'connecting' | 'open' | 'reconnecting' | 'closed' | 'failed';

export type SseFailure = {
  // reason separates what a UI should do: unauthorized (sign in again), forbidden, unsupported (this
  // platform cannot stream; poll), http (another terminal status), protocol (invalid stream or resume ID).
  reason: 'unauthorized' | 'forbidden' | 'unsupported' | 'http' | 'protocol';
  status?: number;
  message: string;
};

export type SseBackoff = {
  initialMs?: number;
  maxMs?: number;
  factor?: number;
  // jitter is the fraction of the delay that may be randomly shaved off: the delay lies in
  // [capped * (1 - jitter), capped]. 0 disables jitter.
  jitter?: number;
  random?: () => number;
};

export type SubscribeOptions = {
  session?: Session;
  // getToken is awaited before every connection attempt, so a refreshed token is used on reconnect.
  getToken?: () => string | null | undefined | Promise<string | null | undefined>;
  // lastEventId starts the stream with a Last-Event-ID header, so the server replays what was missed.
  lastEventId?: string;
  signal?: AbortSignal;
  // fetch replaces the global fetch; React Native passes expo/fetch, whose response body streams.
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  backoff?: SseBackoff;
  // heartbeatTimeoutMs reconnects when nothing (not even a comment line) arrives for this long.
  // Default 45000; 0 disables.
  heartbeatTimeoutMs?: number;
  // onEvent may return a promise; the next chunk is not read until it settles (backpressure), and events
  // are always delivered one at a time in order.
  onEvent: (event: SseEvent) => void | Promise<void>;
  onStateChange?: (state: SseState, failure?: SseFailure) => void;
  // onError sees every failed attempt (network error, retryable status) and the terminal failure.
  // A state observer that throws also reports here. Observer errors do not interrupt the subscription.
  onError?: (error: unknown) => void;
};

export type Subscription = {
  readonly state: SseState;
  readonly lastEventId: string | undefined;
  readonly failure: SseFailure | undefined;
  close(): void;
};

const DEFAULT_BACKOFF = { initialMs: 500, maxMs: 30_000, factor: 2, jitter: 0.5 };
const DEFAULT_HEARTBEAT_MS = 45_000;

// backoffDelay is the reconnect delay for the nth consecutive failure (0 based): exponential, capped, then
// jittered downwards so a fleet of clients does not reconnect in lockstep.
export function backoffDelay(attempt: number, options: SseBackoff = {}, random: () => number = options.random ?? Math.random): number {
  const { initialMs, maxMs, factor, jitter } = { ...DEFAULT_BACKOFF, ...options };
  const capped = Math.min(maxMs, initialMs * factor ** Math.max(0, attempt));
  return Math.round(capped * (1 - jitter * random()));
}

class TerminalError extends Error {
  constructor(readonly failure: SseFailure) {
    super(failure.message);
    this.name = 'SseTerminalError';
  }
}

/** The runtime reports an error of an observer that nobody handles; the subscription goes on. */
const surface = (error: unknown): void => void Promise.reject(error);

// subscribe connects to an SSE endpoint and keeps the connection: it reconnects with jittered, capped
// backoff after a network failure, a 5xx, 408 or 429 (honoring Retry-After), a closed stream or a heartbeat
// timeout, sending Last-Event-ID so the server can replay. After any session renewal, a 401 is terminal, as are other non-retryable 4xx responses, a
// 204, a response that is not text/event-stream and a platform whose fetch cannot stream (state failed with
// reason unsupported; the caller polls instead).
export function subscribe(url: string, options: SubscribeOptions): Subscription {
  const { fetch: custom, heartbeatTimeoutMs = DEFAULT_HEARTBEAT_MS } = options;
  let state: SseState = 'connecting';
  let failure: SseFailure | undefined;
  let lastEventId = options.lastEventId;
  let serverRetryMs: number | undefined;
  let attempt = 0;
  // One renewal per refusal: a server that refuses the new credential too has the last word.
  let renewed = false;
  let attemptController: AbortController | undefined;
  let wake: (() => void) | undefined;
  let closed = false;
  let detachSession: (() => void) | undefined;

  const reportError = (error: unknown) => {
    try {
      options.onError?.(error);
    } catch (observerError) {
      // Do not call a failing error observer recursively.
      surface(observerError);
    }
  };

  const setState = (next: SseState, why?: SseFailure) => {
    if (state === next && !why) return;
    state = next;
    failure = why;
    try {
      options.onStateChange?.(next, why);
    } catch (error) {
      if (options.onError) reportError(error);
      else surface(error);
    }
  };

  const close = () => {
    if (closed) return;
    closed = true;
    detachSession?.();
    options.signal?.removeEventListener('abort', close);
    attemptController?.abort();
    wake?.();
    setState('closed');
  };

  if (options.session && options.getToken) throw new TypeError('session owns getToken');
  const sessionEpoch = options.session?.getSnapshot().epoch;
  if (options.signal?.aborted || sessionBlocked(options.session)) closed = true;
  if (!closed) {
    options.signal?.addEventListener('abort', close, { once: true });
    detachSession = options.session?.subscribe(() => {
      if (options.session?.getSnapshot().epoch !== sessionEpoch || sessionBlocked(options.session) || options.session?.getSnapshot().state === 'anonymous') close();
    });
  }

  // sleep waits for the reconnect delay; close() wakes it at once.
  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(done, Math.min(ms, MAX_TIMER_MS));
      function done() {
        clearTimeout(timer);
        wake = undefined;
        resolve();
      }
      wake = done;
    });

  async function connect(): Promise<'ended'> {
    const controller = new AbortController();
    attemptController = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    const arm = () => {
      if (!heartbeatTimeoutMs) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, heartbeatTimeoutMs);
    };
    try {
      const token = await options.getToken?.();
      if (closed) return 'ended';
      const headers: Record<string, string> = { Accept: 'text/event-stream', ...options.headers };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (lastEventId) {
        // Fetch takes byte strings and trims surrounding spaces and tabs. Replay needs the exact ID.
        if (/^[ \t]|[ \t]$|[^\t\x20-\x7e\x80-\xff]/.test(lastEventId)) {
          throw new TerminalError({ reason: 'protocol', message: 'the stream cursor cannot be sent as Last-Event-ID' });
        }
        headers['Last-Event-ID'] = lastEventId;
      }
      const revision = options.session?.getSnapshot().revision;
      if (options.session) {
        const request = new Request(url, { headers });
        await options.session.authorize(request);
        for (const key of Object.keys(headers)) delete headers[key];
        for (const [key, value] of request.headers) headers[key] = value;
      }
      if (closed) return 'ended';
      arm();
      const response = await (custom ?? globalThis.fetch)(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
        cache: bypassCache(url) ? 'no-store' : undefined,
        credentials: options.session?.credentials ?? options.credentials,
      });
      if (closed) return 'ended';
      if (response.status === 401 && options.session && !renewed && (await retryUnauthorized(options.session, sessionEpoch, revision))) {
        renewed = true;
        throw new Error('the credential was renewed');
      }
      if (closed) return 'ended';
      if (response.status === 401 || response.status === 403) {
        if (options.session && revision === options.session.getSnapshot().revision) {
          // This is an HTTP error body, not an event stream. Close subscriptions now, but keep this
          // bounded read long enough to retain the product error without aborting it in close().
          attemptController = undefined;
          if (!heartbeatTimeoutMs) timer = setTimeout(() => controller.abort(), DEFAULT_HEARTBEAT_MS);
          const failureRevision = await invalidateResponse(options.session, revision, response.status);
          if (failureRevision === undefined) return 'ended';
          const body: unknown = await response.json().catch(() => undefined);
          const code = parseApiErrorObject(body)?.code ?? '';
          options.session.recordFailure({ status: response.status, body }, failureRevision, response.status === 403 ? 'denied' : code.includes('revoked') ? 'revoked' : 'expired');
        }
        throw new TerminalError({
          reason: response.status === 401 ? 'unauthorized' : 'forbidden',
          status: response.status,
          message: `the server refused the stream: ${response.status}`,
        });
      }
      if (response.status === 204) throw new TerminalError({ reason: 'http', status: 204, message: 'the server ended the stream with 204' });
      if (!response.ok) {
        const retryable = response.status >= 500 || response.status === 408 || response.status === 429;
        if (!retryable) throw new TerminalError({ reason: 'http', status: response.status, message: `the stream request failed: ${response.status}` });
        const error = Object.assign(new Error(`the stream request failed: ${response.status}`), {
          status: response.status,
          retryAfterMs: parseRetryAfter(response.headers.get('Retry-After')),
        });
        throw error;
      }
      if (!(response.headers.get('content-type') ?? '').toLowerCase().startsWith('text/event-stream')) {
        throw new TerminalError({ reason: 'protocol', status: response.status, message: 'the response is not text/event-stream' });
      }
      const reader = response.body?.getReader?.();
      if (!reader) throw new TerminalError({ reason: 'unsupported', message: 'this fetch cannot stream a response body' });

      renewed = false;
      setState('open');
      const decoder = new TextDecoder('utf-8');
      let pending: (string | Omit<SseEvent, 'id'>)[] = [];
      let bytes = false;
      const parser = createParser({
        onId: (id) => pending.push(id),
        onEvent: (event) => {
          pending.push({ event: event.event ?? 'message', data: event.data });
        },
        onRetry: (ms) => {
          serverRetryMs = ms;
        },
      });
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return 'ended';
        arm();
        if (!bytes) {
          bytes = true;
          attempt = 0;
        }
        parser.feed(decoder.decode(value, { stream: true }));
        const batch = pending;
        pending = [];
        for (const event of batch) {
          if (closed) return 'ended';
          // Counted when it is handed over, not when it is read: the ones behind it must come again after a failure.
          if (typeof event === 'string') lastEventId = event;
          else await options.onEvent({ ...event, id: lastEventId });
        }
      }
    } catch (error) {
      if (closed) return 'ended';
      if (timedOut) throw new Error('heartbeat timeout');
      throw error;
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
  }

  async function run() {
    while (!closed) {
      let hint: number | undefined;
      try {
        await connect();
        if (closed) return;
      } catch (error) {
        if (closed) return;
        if (error instanceof TerminalError) {
          reportError(error);
          setState('failed', error.failure);
          detachSession?.();
          options.signal?.removeEventListener('abort', close);
          return;
        }
        reportError(error);
        hint = typeof (error as { retryAfterMs?: unknown })?.retryAfterMs === 'number' ? (error as { retryAfterMs: number }).retryAfterMs : undefined;
      }
      setState('reconnecting');
      const base = serverRetryMs ?? backoffDelay(attempt, options.backoff);
      const delay = hint !== undefined ? Math.max(base, Math.min(hint, options.backoff?.maxMs ?? DEFAULT_BACKOFF.maxMs)) : base;
      attempt += 1;
      await sleep(delay);
      if (closed) return;
      setState('connecting');
    }
  }

  if (!closed) {
    setState('connecting');
    void run();
  } else {
    setState('closed');
  }

  return {
    get state() {
      return state;
    },
    get lastEventId() {
      return lastEventId;
    },
    get failure() {
      return failure;
    },
    close,
  };
}
