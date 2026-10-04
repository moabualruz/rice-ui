import { afterEach, expect, test, vi } from 'vitest';
import { applyPushedChanges } from './useLoad';

import {
  MetricsNotConfigured,
  SimilarityNotConfigured,
  addSource,
  removeSource,
  sourceRepos,
  claim,
  reportProgress,
  declareIncident,
  enroll,
  gate,
  scaffold,
  incident,
  reason,
  getContext,
  getPublicStatus,
  getFrontier,
  getNodeHistory,
  getGraph,
  getMetricsRange,
  getOrder,
  getPipelineRuns,
  getReleasePlan,
  mutate,
  putConfig,
  saveView,
  searchItems,
  getSimilar,
  watch,
} from './api';
import { pathOf } from '../test/fetch';
import { isLiveConnected } from './live';

afterEach(() => vi.unstubAllGlobals());

// stubFetch answers every call with body (JSON) and status, recording the path+query and the request.
function stubFetch(body: unknown, status = 200) {
  const calls: { path: string; req: Request | undefined; init?: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ path: pathOf(input), req: input instanceof Request ? input : new Request(`http://localhost${pathOf(input)}`, init), init });
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
    }),
  );
  return calls;
}

test('getFrontier unwraps the items array', async () => {
  const calls = stubFetch({ items: [{ id: 'a' }] });
  expect(await getFrontier()).toEqual([{ id: 'a' }]);
  expect(calls.map((c) => c.path)).toEqual(['/api/frontier']);
  expect(calls[0].init?.cache).toBe('no-store');
});

test('getPublicStatus reads only the anonymous status endpoint and fills empty lists', async () => {
  const calls = stubFetch({ services: [{ title: 'Public API', status: 'operational' }], incidents: null });
  expect(await getPublicStatus()).toEqual({ services: [{ title: 'Public API', status: 'operational' }], incidents: [] });
  expect(calls[0].path).toBe('/api/status/public');
});

test('getPublicStatus forwards cancellation to the anonymous request', async () => {
  const calls = stubFetch({});
  const controller = new AbortController();
  await getPublicStatus(controller.signal);
  controller.abort();
  expect(calls[0].req?.signal.aborted).toBe(true);
});

test('getFrontier scopes the query and defaults missing items to empty', async () => {
  const calls = stubFetch({});
  expect(await getFrontier('ws/main')).toEqual([]);
  expect(calls[0].path).toBe('/api/frontier?scope=ws%2Fmain');
});

test('getFrontier throws on a non-ok response', async () => {
  stubFetch('nope', 500);
  await expect(getFrontier()).rejects.toThrow('frontier request failed: 500');
});

test('getOrder sends kind then scope and fills null lists', async () => {
  const calls = stubFetch({ ordered: null, cyclic: null });
  expect(await getOrder('Issue', 'workspace/1')).toEqual({ ordered: [], cyclic: [] });
  expect(calls[0].path).toBe('/api/order?kind=Issue&scope=workspace%2F1');
});

test('getContext encodes the id into the path and fills null lists', async () => {
  const item = { id: 'iss/1', kind: 'Issue', title: 't', status: 'open', blockedBy: 0, unblocks: 0 };
  const calls = stubFetch({ item, blockers: null, related: null, links: null, steps: null, gather: null });
  expect(await getContext('iss/1')).toEqual({ item, blockers: [], related: [], links: [], steps: [], gather: [], stackTrace: [], enrichments: [] });
  expect(calls[0].path).toBe('/api/context/iss%2F1');
});

test('getReleasePlan returns the served release notes (null lists read as empty)', async () => {
  const release = { id: 'rel:v0.1', kind: 'Release', title: 'v0.1', status: 'active', blockedBy: 0, unblocks: 0 };
  const note = { ...release, id: 'iss:1', kind: 'Issue', title: 'shipped', status: 'resolved' };
  const calls = stubFetch({
    release,
    status: 'active',
    total: 1,
    done: 1,
    open: 0,
    shippable: true,
    remaining: null,
    contents: [note],
    notes: [
      { section: 'Added', items: [note] },
      { section: 'Fixed', items: null },
      { section: 'Security', items: null, entries: ['signed archives'] },
    ],
    supersedes: null,
    changelog: '',
  });
  const plan = await getReleasePlan('rel:v0.1');
  expect(plan.notes).toEqual([
    { section: 'Added', items: [note], entries: [] },
    { section: 'Fixed', items: [], entries: [] },
    { section: 'Security', items: [], entries: ['signed archives'] },
  ]);
  expect(plan.remaining).toEqual([]);
  expect(plan.supersedes).toEqual([]);
  expect(calls[0].path).toBe('/api/release/rel%3Av0.1');
});

test('mutate posts one batch as {mutations}', async () => {
  const calls = stubFetch({ applied: 1 });
  expect(await mutate([{ op: 'set-status', id: 'iss/1', status: 'done' }])).toEqual({ applied: 1 });
  expect(calls[0].path).toBe('/api/mutate');
  expect(calls[0].req?.method).toBe('POST');
  expect(await calls[0].req?.json()).toEqual({ mutations: [{ op: 'set-status', id: 'iss/1', status: 'done' }] });
});

test('mutate surfaces the server detail on a rejected batch', async () => {
  stubFetch({ title: 'Forbidden', status: 403, detail: 'not allowed to write iss/1' }, 403);
  await expect(mutate([{ op: 'set-status', id: 'iss/1', status: 'done' }])).rejects.toThrow('mutate failed: 403 not allowed to write iss/1');
});

test('putConfig sends the bearer token and surfaces a rejection', async () => {
  const calls = stubFetch('unauthorized\n', 401);
  const cfg = { mode: 'solo', isolation: 'shared', addr: ':1', storePath: 'x.db', sources: [], slos: [] };
  await expect(putConfig(cfg, 'tok')).rejects.toThrow('config save failed: 401 unauthorized');
  expect(calls[0].req?.method).toBe('PUT');
  expect(calls[0].req?.headers.get('Authorization')).toBe('Bearer tok');
});

test('putConfig sends only the patch as JSON and fills the saved lists', async () => {
  const calls = stubFetch({ mode: 'solo', isolation: 'shared', addr: ':1', storePath: 'x.db', sources: null, slos: null, views: null });
  const saved = await putConfig({ views: [{ id: 'v', title: 'V', op: 'frontier' }] }, 'tok');
  expect(saved).toMatchObject({ sources: [], slos: [], views: [] });
  expect(calls[0].req?.headers.get('Content-Type')).toBe('application/json');
  expect(await calls[0].req?.json()).toEqual({ views: [{ id: 'v', title: 'V', op: 'frontier' }] });
});

test('saveView posts the one view as the signed-in user, with no key, and surfaces a conflict', async () => {
  const calls = stubFetch('view ready exists\n', 409);
  const v = { id: 'ready', title: 'Ready', op: 'frontier' };
  await expect(saveView(v)).rejects.toThrow('view save failed: 409 view ready exists');
  expect(calls[0].req?.method).toBe('POST');
  expect(calls[0].path).toBe('/api/views');
  expect(calls[0].req?.headers.get('Authorization')).toBeNull();
  expect(await calls[0].req?.json()).toEqual(v);
});

// forge_hits is high-volume sync telemetry. It reaches Activity directly without refetching every view.
test('watch passes versioned pushed data including forge_hits, reconciles unknown messages, and closes', () => {
  expect(typeof EventSource).toBe('undefined');
  const unsupported = vi.fn();
  const stopUnsupported = watch(unsupported);
  expect(stopUnsupported).toBeTypeOf('function');
  expect(unsupported).toHaveBeenCalledWith(null);
  stopUnsupported();

  let source: {
    onmessage: ((e: unknown) => void) | null;
    onopen: (() => void) | null;
    onerror: (() => void) | null;
  } | undefined;
  const close = vi.fn();
  vi.stubGlobal(
    'EventSource',
    class {
      onmessage: ((e: unknown) => void) | null = null;
      onopen: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        source = this;
      }
      close = close;
    },
  );
  const onEvent = vi.fn();
  const stop = watch(onEvent);
  source!.onopen!(); // the first healthy connection needs no extra snapshot
  const change = { schemaVersion: 1, cursor: 7, id: 7, ts: '2026-09-26T00:00:00Z', kind: 'set-status', summary: 'status changed', changes: { 'iss/1': { status: { old: 'open', new: 'resolved' } } } };
  source!.onmessage!({ data: JSON.stringify(change) });
  source!.onmessage!({ data: JSON.stringify({ ...change, cursor: 8, id: 8, kind: 'a-kind-added-later' }) });
  const telemetry = { schemaVersion: 1, cursor: 9, id: 9, ts: '2026-09-26T00:00:01Z', kind: 'forge_hits', summary: 'github:o/r 1 0 0' };
  source!.onmessage!({ data: JSON.stringify(telemetry) });
  source!.onmessage!({ data: 'not json' });
  source!.onmessage!({ data: JSON.stringify({ ...change, cursor: 10, id: 10, changes: { 'iss/1': { status: null } } }) });
  source!.onerror!();
  source!.onerror!(); // one reconciliation per disconnected period
  source!.onopen!(); // EventSource reconnects and replays from Last-Event-ID
  expect(onEvent).toHaveBeenCalledTimes(7);
  expect(onEvent).toHaveBeenNthCalledWith(1, change);
  expect(onEvent).toHaveBeenNthCalledWith(2, expect.objectContaining({ kind: 'a-kind-added-later' }));
  expect(onEvent).toHaveBeenNthCalledWith(3, telemetry);
  expect(onEvent).toHaveBeenNthCalledWith(4, null);
  expect(onEvent).toHaveBeenNthCalledWith(5, null);
  expect(onEvent).toHaveBeenNthCalledWith(6, null);
  expect(onEvent).toHaveBeenNthCalledWith(7, null);
  stop();
  expect(close).toHaveBeenCalled();
});

test('watch keeps a safe gauge at A after A to B to A and replayed older deltas', () => {
  let source: { onmessage: ((e: { data: string }) => void) | null; onopen: (() => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  let gauge = { machine: { id: 'mc:a' }, health: { cpu: 0.1 }, healthObservedAt: { cpu: '2026-09-26T12:00:00Z' } };
  const onEvent = vi.fn((event) => { if (event) gauge = applyPushedChanges(gauge, event); });
  const stop = watch(onEvent);
  const first = { schemaVersion: 1, cursor: 10, id: 10, kind: 'machine_health', ts: '2026-09-26T12:01:00Z', summary: 'machine sample', changes: { 'mc:a': { 'health.cpu': { old: 0.1, new: 0.8 }, 'healthObservedAt.cpu': { old: '2026-09-26T12:00:00Z', new: '2026-09-26T12:01:00Z' } } } };
  const second = { ...first, cursor: 11, id: 11, ts: '2026-09-26T12:02:00Z', changes: { 'mc:a': { 'health.cpu': { old: 0.8, new: 0.1 }, 'healthObservedAt.cpu': { old: first.ts, new: '2026-09-26T12:02:00Z' } } } };
  const send = (event: typeof first) => source!.onmessage!({ data: JSON.stringify(event) });
  source!.onopen!();
  send(first);
  expect(gauge.health.cpu).toBe(0.8);
  send(second);
  expect(gauge.health.cpu).toBe(0.1);
  send(second);
  source!.onopen!(); // reopening reconciles but cannot make an old delta new again
  send(first);
  expect(gauge.health.cpu).toBe(0.1);
  expect(gauge.healthObservedAt.cpu).toBe(second.ts);
  expect(onEvent.mock.calls.filter(([event]) => event !== null)).toHaveLength(2);
  expect(onEvent).toHaveBeenCalledWith(null);
  stop();
});

test.each([{ kind: 'reset', cursor: 0 }, { kind: 'reset', cursor: 2 }, { kind: 'bootstrap', cursor: 0 }])('watch rebases on $kind $cursor and keeps malformed and unknown recovery', ({ kind, cursor }) => {
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  const onEvent = vi.fn();
  const stop = watch(onEvent);
  const frame = (id: number, eventKind: string) => ({ schemaVersion: 1, cursor: id, id, kind: eventKind, ts: '', summary: '' });
  const send = (event: unknown) => source!.onmessage!({ data: JSON.stringify(event) });
  send(frame(100, 'machine_health'));
  send(frame(cursor, kind));
  send(frame(cursor + 1, 'a-kind-added-later'));
  source!.onmessage!({ data: 'not json' });
  send({ ...frame(200, 'machine_health'), changes: { 'mc:a': { status: null } } });
  send(frame(cursor + 2, 'machine_health'));
  send(frame(cursor + 1, 'a-kind-added-later'));
  expect(onEvent.mock.calls.map(([event]) => event?.cursor ?? null)).toEqual([100, cursor, cursor + 1, null, null, cursor + 2]);
  stop();
});

test('watch rejects unsafe fractional and negative cursors without advancing its applied cursor', () => {
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  const onEvent = vi.fn();
  const stop = watch(onEvent);
  const frame = (cursor: number, kind = 'set-status') => ({ schemaVersion: 1, cursor, id: cursor, kind, ts: '', summary: '' });
  for (const event of [frame(4), frame(4.5), frame(-1, 'bootstrap'), frame(Number.MAX_SAFE_INTEGER + 1), frame(5)]) {
    source!.onmessage!({ data: JSON.stringify(event) });
  }
  expect(onEvent.mock.calls.map(([event]) => event?.cursor ?? null)).toEqual([4, null, null, null, 5]);
  stop();
});

function watchSources() {
  class Source {
    readyState = 0;
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    close = vi.fn(() => { this.readyState = 2; });
    constructor(readonly url: string) { sources.push(this); }
  }
  const sources: Source[] = [];
  vi.stubGlobal('EventSource', Source);
  return sources;
}

test.each(['true', 1, null, {}])('watch refuses malformed pipeline series invalidation %j without advancing its cursor', (pipelineSeriesChanged) => {
  const sources = watchSources();
  const onEvent = vi.fn();
  const stop = watch(onEvent);
  try {
    const frame = { schemaVersion: 1, cursor: 1, id: 1, kind: 'title_update', ts: 't', summary: 'change', nodes: ['pipeline/old'], nodeCount: 1 };
    sources[0].onmessage!({ data: JSON.stringify({ ...frame, pipelineSeriesChanged }) });
    sources[0].onmessage!({ data: JSON.stringify({ ...frame, pipelineSeriesChanged: true }) });
    expect(onEvent.mock.calls.map(([event]) => event?.cursor ?? null)).toEqual([null, 1]);
  } finally {
    stop();
  }
});

test.each([{}, 7])('watch refuses malformed node references %j without advancing its applied cursor', (nodes) => {
  const sources = watchSources();
  const onEvent = vi.fn();
  const stop = watch(onEvent);
  try {
    const frame = { schemaVersion: 1, cursor: 1, id: 1, kind: 'search_index', ts: 't', summary: 'search index updated', nodes, nodeCount: 1 };
    sources[0].onmessage!({ data: JSON.stringify(frame) });
    const valid = { ...frame, nodes: ['selected'] };
    sources[0].onmessage!({ data: JSON.stringify(valid) });
    expect(onEvent.mock.calls.map(([event]) => event)).toEqual([null, valid]);
  } finally {
    stop();
  }
});

test.each([undefined, null, [], ['selected']])('watch preserves references %j through reset and reconnect', (nodes) => {
  const sources = watchSources();
  const onEvent = vi.fn();
  const stop = watch(onEvent);
  try {
    sources[0].onopen!();
    const send = (cursor: number, kind: string) => sources[0].onmessage!({ data: JSON.stringify({ schemaVersion: 1, cursor, id: cursor, kind, ts: 't', summary: 'change', nodes }) });
    send(9, 'set-status');
    send(0, 'reset');
    send(1, 'search_index');
    sources[0].onopen!();
    expect(onEvent.mock.calls.map(([event]) => event?.cursor ?? null)).toEqual([9, 0, 1, null]);
    expect(onEvent.mock.calls[0][0]?.nodes).toEqual(nodes);
    expect(onEvent.mock.calls[2][0]?.nodes).toEqual(nodes);
  } finally {
    stop();
  }
});

test('watch reconstructs CLOSED through transient failures with the safe applied cursor and stops on success', async () => {
  vi.useFakeTimers();
  const sources = watchSources();
  const fetch = vi.fn().mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
    .mockResolvedValueOnce(new Response('', { headers: { 'Content-Type': 'text/event-stream' } }));
  vi.stubGlobal('fetch', fetch);
  const onEvent = vi.fn();
  const stop = watch(onEvent);
  try {
    sources[0].readyState = 1;
    sources[0].onopen!();
    const frame = (cursor: number, kind = 'set-status') => ({ schemaVersion: 1, cursor, id: cursor, kind, ts: '', summary: '' });
    sources[0].onmessage!({ data: JSON.stringify(frame(7)) });
    sources[0].onmessage!({ data: JSON.stringify(frame(8.5)) });
    sources[0].readyState = 2;
    sources[0].onerror!();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe('/api/watch?after=7');
    expect(fetch.mock.calls[0][1]).toEqual({ signal: expect.any(AbortSignal), cache: 'no-store' });
    expect(sources).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sources).toHaveLength(2);
    expect(sources[1].url).toBe('/api/watch?after=7');
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    sources[0].onopen!();
    sources[0].onmessage!({ data: JSON.stringify(frame(100)) });
    expect(isLiveConnected()).toBe(false);
    sources[1].readyState = 1;
    sources[1].onopen!();
    expect(isLiveConnected()).toBe(true);
    sources[1].onmessage!({ data: JSON.stringify(frame(7)) });
    sources[1].onmessage!({ data: JSON.stringify(frame(2, 'reset')) });
    sources[1].onmessage!({ data: JSON.stringify(frame(3)) });
    expect(onEvent.mock.calls.flatMap(([event]) => event ? [event.cursor] : [])).toEqual([7, 2, 3]);
    const calls = onEvent.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onEvent).toHaveBeenCalledTimes(calls);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    stop();
    vi.useRealTimers();
  }
});

test.each([401, 403, 404, 200])('watch stops CLOSED recovery for terminal HTTP%s or a non-stream response', async (status) => {
  vi.useFakeTimers();
  const sources = watchSources();
  const fetch = vi.fn(async () => new Response('not a stream', { status, headers: { 'Content-Type': 'text/html' } }));
  vi.stubGlobal('fetch', fetch);
  const onEvent = vi.fn();
  const stop = watch(onEvent);
  try {
    sources[0].readyState = 2;
    sources[0].onerror!();
    await vi.advanceTimersByTimeAsync(1000);
    const calls = onEvent.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pageshow'));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onEvent).toHaveBeenCalledTimes(calls);
    expect(sources).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(isLiveConnected()).toBe(false);
  } finally {
    stop();
    vi.useRealTimers();
  }
});

test('watch leaves CONNECTING retries to the native transport', async () => {
  vi.useFakeTimers();
  const sources = watchSources();
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const stop = watch(vi.fn());
  try {
    sources[0].onerror!();
    await vi.advanceTimersByTimeAsync(31_000);
    expect(fetch).not.toHaveBeenCalled();
    expect(sources).toHaveLength(1);
    sources[0].readyState = 1;
    sources[0].onopen!();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    stop();
    vi.useRealTimers();
  }
});

test('watch stopping during a held CLOSED probe cancels it and rejects its late replacement', async () => {
  vi.useFakeTimers();
  const sources = watchSources();
  let resolve!: (response: Response) => void;
  let signal: AbortSignal | undefined;
  vi.stubGlobal('fetch', vi.fn((_url, options: RequestInit) => {
    signal = options.signal ?? undefined;
    return new Promise<Response>((yes) => { resolve = yes; });
  }));
  const onEvent = vi.fn();
  const stop = watch(onEvent);
  try {
    sources[0].readyState = 2;
    sources[0].onerror!();
    await vi.advanceTimersByTimeAsync(1000);
    expect(signal?.aborted).toBe(false);
    stop();
    expect(signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    const calls = onEvent.mock.calls.length;
    resolve(new Response('', { headers: { 'Content-Type': 'text/event-stream' } }));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sources).toHaveLength(1);
    expect(onEvent).toHaveBeenCalledTimes(calls);
    expect(sources[0].close).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

test('watch aborts a stalled CLOSED header probe at its bounded deadline', async () => {
  vi.useFakeTimers();
  const sources = watchSources();
  const signals: AbortSignal[] = [];
  vi.stubGlobal('fetch', vi.fn((_url, options: RequestInit) => new Promise<Response>((_resolve, reject) => {
    const signal = options.signal!;
    signals.push(signal);
    signal.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError')), { once: true });
  })));
  const stop = watch(vi.fn());
  try {
    sources[0].readyState = 2;
    sources[0].onerror!();
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(29_999);
    expect(signals[0].aborted).toBe(false);
    expect(signals).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(signals[0].aborted).toBe(true);
    expect(sources).toHaveLength(1);
    stop();
    expect(signals.every((signal) => signal.aborted)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

test('snapshot recovery backs off only while the event stream is disconnected', async () => {
  vi.useFakeTimers();
  try {
    let source: { onopen: (() => void) | null; onerror: (() => void) | null } | undefined;
    vi.stubGlobal(
      'EventSource',
      class {
        onopen: (() => void) | null = null;
        onerror: (() => void) | null = null;
        onmessage: ((e: unknown) => void) | null = null;
        constructor() {
          source = this;
        }
        close() {}
      },
    );
    const onEvent = vi.fn();
    const stop = watch(onEvent);

    source!.onopen!(); // healthy initial connection does not poll
    expect(onEvent).not.toHaveBeenCalled();
    source!.onerror!();
    source!.onerror!(); // repeated browser retries do not reset the backoff
    expect(onEvent).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(999);
    expect(onEvent).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(onEvent).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(1999);
    expect(onEvent).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(onEvent).toHaveBeenCalledTimes(3);

    source!.onopen!(); // reconnect resumes push and cancels fallback reads
    expect(onEvent).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onEvent).toHaveBeenCalledTimes(4);
    stop();
  } finally {
    vi.useRealTimers();
  }
});

test('watch reconciles on a later open even when EventSource did not report an error', () => {
  let source: { onopen: (() => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onmessage: ((e: unknown) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  const onEvent = vi.fn();
  const stop = watch(onEvent);

  source!.onopen!();
  expect(onEvent).not.toHaveBeenCalled();
  source!.onopen!();
  expect(onEvent).toHaveBeenCalledExactlyOnceWith(null);

  stop();
});

test('watch skips focus and resume reconciliation while healthy, and keeps it while disconnected', () => {
  let source: { onopen: (() => void) | null; onerror: (() => void) | null } | undefined;
  const documentListeners = new Map<string, EventListener>();
  const windowListeners = new Map<string, EventListener>();
  vi.stubGlobal('document', {
    visibilityState: 'hidden',
    addEventListener: vi.fn((type: string, listener: EventListener) => documentListeners.set(type, listener)),
    removeEventListener: vi.fn((type: string) => documentListeners.delete(type)),
  });
  vi.stubGlobal('window', {
    addEventListener: vi.fn((type: string, listener: EventListener) => windowListeners.set(type, listener)),
    removeEventListener: vi.fn((type: string) => windowListeners.delete(type)),
  });
  vi.stubGlobal('EventSource', class {
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onmessage: ((e: unknown) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  const onEvent = vi.fn();
  const stop = watch(onEvent);
  source!.onopen!();
  expect(onEvent).not.toHaveBeenCalled();

  expect(documentListeners.get('visibilitychange')).toBeTypeOf('function');
  expect(windowListeners.get('pageshow')).toBeTypeOf('function');
  documentListeners.get('visibilitychange')!(new Event('visibilitychange'));
  expect(onEvent).not.toHaveBeenCalled();
  (document as unknown as { visibilityState: string }).visibilityState = 'visible';
  documentListeners.get('visibilitychange')!(new Event('visibilitychange'));
  windowListeners.get('pageshow')!(new Event('pageshow'));
  expect(onEvent).not.toHaveBeenCalled();

  source!.onerror!();
  documentListeners.get('visibilitychange')!(new Event('visibilitychange'));
  windowListeners.get('pageshow')!(new Event('pageshow'));
  expect(onEvent).toHaveBeenCalledTimes(3);
  expect(onEvent).toHaveBeenNthCalledWith(1, null);
  expect(onEvent).toHaveBeenNthCalledWith(2, null);
  expect(onEvent).toHaveBeenNthCalledWith(3, null);

  stop();
  expect(document.removeEventListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
  expect(window.removeEventListener).toHaveBeenCalledWith('pageshow', expect.any(Function));
});

test('getMetricsRange asks for an explicit window ending now', async () => {
  vi.useFakeTimers({ now: Date.UTC(2026, 8, 23, 12, 0, 0), toFake: ['Date'] });
  const calls = stubFetch({ data: { result: [] } });
  await getMetricsRange('up', 3600, 60);
  vi.useRealTimers();
  const end = Date.UTC(2026, 8, 23, 12, 0, 0) / 1000;
  expect(calls[0].path).toBe(`/api/metrics/query_range?query=up&start=${end - 3600}&end=${end}&step=60`);
});

test('searchItems queries /api/search with the scope and tolerates a null item list', async () => {
  const calls = stubFetch({ items: null });
  expect(await searchItems('web hook', 'ws:1')).toEqual([]);
  expect(calls[0].path).toBe('/api/search?q=web%20hook&scope=ws%3A1');
});

test('getSimilar asks /api/similar by id, tolerates a null list, and names the canonical unconfigured backend', async () => {
  const calls = stubFetch({ items: null });
  expect(await getSimilar('iss/1', 5)).toEqual([]);
  expect(calls[0].path).toBe('/api/similar?id=iss%2F1&k=5');
  stubFetch({ title: 'Service Unavailable', status: 503, detail: 'similar: embedding backend not configured', errors: [{ message: 'not configured: similar: no embedding backend configured (set RICE_EMBED_URL and RICE_EMBED_MODEL, or RICE_EMBED_MODEL=builtin-hash)' }] }, 503);
  await expect(getSimilar('iss/1')).rejects.toBeInstanceOf(SimilarityNotConfigured);
  await expect(getSimilar('iss/1')).rejects.toMatchObject({ name: 'SimilarityNotConfigured', retryable: false });
});

test('getGraph names a missing node on 404, fails on any other error, and fills null lists', async () => {
  stubFetch('not found', 404);
  await expect(getGraph('iss/404')).rejects.toThrow('No node with id "iss/404".');
  stubFetch('boom', 500);
  await expect(getGraph('iss/1')).rejects.toThrow('graph request failed: 500');
  const calls = stubFetch({ root: 'iss/1', depth: 2, nodes: null, edges: null });
  expect(await getGraph('iss/1', 2)).toEqual({ root: 'iss/1', depth: 2, nodes: [], edges: [] });
  expect(calls[0].path).toBe('/api/graph?id=iss%2F1&depth=2');
});

test('getMetricsRange tells an unconfigured backend (503) apart from a failed request', async () => {
  stubFetch('metrics backend not configured', 503);
  await expect(getMetricsRange()).rejects.toBeInstanceOf(MetricsNotConfigured);
  stubFetch('bad gateway', 502);
  await expect(getMetricsRange()).rejects.toThrow('metrics request failed: 502');
});

test('saveView returns the view as the server stored it', async () => {
  const v = { id: 'ready', title: 'Ready', op: 'frontier' };
  stubFetch(v, 201);
  expect(await saveView(v)).toEqual(v);
});

test('a refused write names every reason the server gave, before its generic detail', async () => {
  stubFetch({ status: 400, detail: 'mutation failed', errors: [{ message: 'cycle: a blocks b blocks a' }] }, 400);
  await expect(mutate([{ op: 'add-edge', src: 'a', dst: 'b', rel: 'blocks' }])).rejects.toThrow('mutate failed: 400 cycle: a blocks b blocks a');
  expect(reason({ detail: 'mutation failed', errors: [] })).toBe('mutation failed');
  expect(reason(undefined)).toBe(undefined);
});

test('reportProgress posts the status and note, and surfaces a refusal', async () => {
  const calls = stubFetch({ item: { id: 'iss:1', status: 'open' }, writeBack: [] });
  expect(await reportProgress('iss:1', { status: 'open' })).toMatchObject({ item: { status: 'open' } });
  expect(calls[0].path).toBe('/api/progress');
  expect(await calls[0].req?.json()).toEqual({ id: 'iss:1', status: 'open' });
  stubFetch({ status: 400, detail: 'progress failed', errors: [{ message: 'owned by gitea' }] }, 400);
  await expect(reportProgress('iss:1', { status: 'open' })).rejects.toThrow('progress failed: 400 owned by gitea');
});

test('claim leases an item to the claimer and surfaces a refusal', async () => {
  const calls = stubFetch({ id: 'iss:1', claimer: 'mkh', expiresAt: 'soon' });
  expect(await claim('iss:1', 'mkh')).toMatchObject({ claimer: 'mkh' });
  expect(calls[0].path).toBe('/api/claim');
  expect(await calls[0].req?.json()).toEqual({ id: 'iss:1', claimer: 'mkh' });
  stubFetch({ status: 409, detail: 'claimed by someone else', errors: [{ message: 'held by ana' }] }, 409);
  await expect(claim('iss:1', 'mkh')).rejects.toThrow('claim failed: 409 held by ana');
});

test('incident posts one lifecycle action and surfaces a refusal', async () => {
  const calls = stubFetch({ id: 'inc:1', kind: 'Incident', title: 'down', status: 'acknowledged', blockedBy: 0, unblocks: 0 });
  expect(await incident('inc:1', 'ack')).toMatchObject({ status: 'acknowledged' });
  expect(calls[0].path).toBe('/api/incidents');
  expect(await calls[0].req?.json()).toEqual({ id: 'inc:1', action: 'ack' });
  stubFetch({ status: 400, detail: 'bad', errors: [{ message: 'already resolved' }] }, 400);
  await expect(incident('inc:1', 'resolve')).rejects.toThrow('incident resolve failed: 400 already resolved');
});

test('scaffold, declareIncident, gate and enroll post their bodies and surface the refusal reason', async () => {
  let calls = stubFetch({ applied: 2 });
  expect(await scaffold({ id: 'rel:v1', kind: 'Release', title: 'v1', project: 'ws:a' })).toEqual({ applied: 2 });
  expect(calls[0].path).toBe('/api/scaffold');
  expect(await calls[0].req?.json()).toEqual({ id: 'rel:v1', kind: 'Release', title: 'v1', project: 'ws:a' });
  stubFetch({ status: 409, detail: 'create failed', errors: [{ message: 'rel:v1 exists' }] }, 409);
  await expect(scaffold({ id: 'rel:v1', title: 'v1' })).rejects.toThrow('create failed: 409 rel:v1 exists');

  calls = stubFetch({ id: 'incident:x', kind: 'Incident', title: 'x', status: 'open', blockedBy: 0, unblocks: 0 });
  expect(await declareIncident({ id: 'incident:x', title: 'x', severity: 'page' })).toMatchObject({ id: 'incident:x' });
  expect(await calls[0].req?.json()).toEqual({ action: 'declare', id: 'incident:x', title: 'x', severity: 'page' });
  stubFetch({ status: 400, detail: 'bad', errors: [{ message: 'needs occursIn' }] }, 400);
  await expect(declareIncident({ id: 'i', title: 'x', severity: 'page' })).rejects.toThrow('declare failed: 400 needs occursIn');

  calls = stubFetch({ decision: 'promote' });
  expect(await gate('rel:v1', 1, 1)).toEqual({ decision: 'promote' });
  expect(await calls[0].req?.json()).toEqual({ release: 'rel:v1', health: 1, minHealth: 1 });
  stubFetch({ status: 404, detail: 'no release' }, 404);
  await expect(gate('rel:v9', 1, 1)).rejects.toThrow('gate failed: 404 no release');

  calls = stubFetch({ machine: 'agent:m', token: 't', expiresAt: 'x', person: 'p', serves: '' });
  expect(await enroll('m')).toMatchObject({ token: 't' });
  expect(await calls[0].req?.json()).toEqual({ machine: 'm' });
  calls = stubFetch({ machine: 'agent:m', token: 't', expiresAt: 'x', person: 'p', serves: 'ws:a' });
  await enroll('m', 'ws:a');
  expect(await calls[0].req?.json()).toEqual({ machine: 'm', serves: 'ws:a' });
  stubFetch({ status: 403, detail: 'forbidden' }, 403);
  await expect(enroll('m')).rejects.toThrow('enroll failed: 403 forbidden');
});

test('addSource sends the typed token once with the admin key and answers the saved entry, which holds only its reference', async () => {
  const calls = stubFetch({ source: { name: 'gl', kind: 'gitlab', repo: 'g/p', token: 'bao://kv/rice/gl#token' } }, 201);
  const saved = await addSource({ name: 'gl', kind: 'gitlab', repo: 'g/p' }, 'glpat-typed', 'adm');
  expect(saved.token).toBe('bao://kv/rice/gl#token');
  expect(calls[0].path).toBe('/api/sources');
  expect(calls[0].req?.method).toBe('POST');
  expect(calls[0].req?.headers.get('Authorization')).toBe('Bearer adm');
  expect(await calls[0].req?.json()).toEqual({ source: { name: 'gl', kind: 'gitlab', repo: 'g/p' }, token: 'glpat-typed' });
});

test('sourceRepos lists an account for the Add source picker with the admin key; a refusal reads as what it means', async () => {
  let calls = stubFetch({ repos: ['acme/app', 'acme/web'] });
  expect(await sourceRepos({ kind: 'github', owner: 'acme', token: 't' }, 'adm')).toEqual(['acme/app', 'acme/web']);
  expect(calls[0].path).toBe('/api/sources/repos');
  expect(calls[0].req?.headers.get('Authorization')).toBe('Bearer adm');
  expect(await calls[0].req?.json()).toEqual({ kind: 'github', owner: 'acme', token: 't' });
  calls = stubFetch({ repos: null });
  expect(await sourceRepos({ kind: 'github', owner: 'acme' }, 'adm')).toEqual([]);
  calls = stubFetch({ errors: [{ message: 'why' }] }, 401);
  await expect(sourceRepos({ kind: 'github', owner: 'acme' }, '')).rejects.toThrow(/repository listing failed: The admin key is missing or wrong \(why\)/);
  expect(calls).toHaveLength(1);
});

test('addSource without a token sends none; each refusal reads as what it means', async () => {
  let calls = stubFetch({ source: { name: 'gh', kind: 'github', repo: 'a/b' } }, 201);
  await addSource({ name: 'gh', kind: 'github', repo: 'a/b' }, '', 'adm');
  expect(await calls[0].req?.json()).toEqual({ source: { name: 'gh', kind: 'github', repo: 'a/b' } });
  for (const [status, text] of [
    [400, 'The definition is invalid'],
    [401, 'The admin key is missing or wrong'],
    [403, 'needs its own token'],
    [409, 'A source with that name exists'],
    [502, 'The vault refused the token'],
    [503, 'no vault write path'],
  ] as const) {
    calls = stubFetch({ errors: [{ message: 'why' }] }, status);
    await expect(addSource({ name: 'gh', kind: 'github', repo: 'a/b' }, 't', 'adm')).rejects.toThrow(new RegExp(`source add failed: .*${text}.*\\(why\\)`));
  }
  calls = stubFetch({}, 418);
  await expect(addSource({ name: 'gh', kind: 'github', repo: 'a/b' }, '', 'adm')).rejects.toThrow('source add failed: 418');
});

test('removeSource deletes the entry with the admin key, then prunes each sync source it names', async () => {
  const calls: { method: string; path: string; auth: string | null; body: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request;
      calls.push({ method: req.method, path: pathOf(input), auth: req.headers.get('Authorization'), body: req.method === 'POST' ? await req.text() : '' });
      if (req.method === 'DELETE') return new Response(JSON.stringify({ name: 'gl', secretDeleted: true, prune: ['gl', 'gl-wiki'] }));
      return new Response(JSON.stringify({ source: 'gl', nodes: 3, edges: 1, events: 0, backup: '', dryRun: false }));
    }),
  );
  expect(await removeSource('gl', 'adm')).toEqual({ secretDeleted: true, pruned: ['gl', 'gl-wiki'] });
  expect(calls.map((c) => `${c.method} ${c.path} ${c.auth}`)).toEqual(['DELETE /api/sources/gl Bearer adm', 'POST /api/sources/prune Bearer adm', 'POST /api/sources/prune Bearer adm']);
  expect(JSON.parse(calls[2].body)).toEqual({ name: 'gl-wiki', confirm: true });
});

test('removeSource: an unknown source and a failed prune each read as such', async () => {
  stubFetch({ errors: [{ message: 'no source gl' }] }, 404);
  await expect(removeSource('gl', 'adm')).rejects.toThrow('source remove failed: No such source (no source gl)');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      (input as Request).method === 'DELETE' ? new Response(JSON.stringify({ name: 'gl', secretDeleted: false, prune: ['gl'] })) : new Response(JSON.stringify({ errors: [{ message: 'locked' }] }), { status: 500 }),
    ),
  );
  await expect(removeSource('gl', 'adm')).rejects.toThrow('removed gl, but pruning gl failed: 500 locked');
});

test('getPipelineRuns asks for the scope and run count and unwraps the list', async () => {
  const calls = stubFetch({ pipelines: [{ title: 'ci', parent: 'repo/a', runs: [] }] });
  expect(await getPipelineRuns('ws:a', 3)).toEqual([{ title: 'ci', parent: 'repo/a', runs: [] }]);
  expect(calls[0].path).toBe('/api/pipelines/runs?scope=ws%3Aa&runs=3');
  stubFetch({ pipelines: null });
  expect(await getPipelineRuns()).toEqual([]);
});

test('getNodeHistory looks past telemetry-only events so a status change is not swamped by heartbeats', async () => {
  const beat = (id: number) => ({ id, ts: 't', kind: 'machine_health', summary: '', nodes: ['n'], nodeCount: 1, changes: { n: { 'health.cpu': { old: 1, new: 2 } } } });
  const flip = { id: 1, ts: 't', kind: 'sync', summary: '', nodes: ['n'], nodeCount: 1, changes: { n: { status: { old: 'up', new: 'down' } } } };
  const noop = { id: 2, ts: 't', kind: 'sync', summary: '', nodes: ['n'], nodeCount: 1 };
  const calls = stubFetch({ events: [...Array.from({ length: 60 }, (_, i) => beat(100 - i)), noop, flip] });
  const h = await getNodeHistory('n');
  expect(h.map((e) => e.id)).toEqual([2, 1]);
  expect(calls[0].path).toContain('node=n');
  expect(calls[0].path).toContain('limit=500');
  expect((await getNodeHistory('n', 1)).map((e) => e.id)).toEqual([2]);
});
