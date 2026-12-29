// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createMemoryTokenStore, createSession } from '../src/session';
import { backoffDelay, type SseEvent, type SseState, subscribe } from '../src/sse';
import { type StubServer, startStub, VALID_TOKEN } from './stub-server';

let stub: StubServer;
beforeAll(async () => {
  stub = await startStub();
});
afterAll(() => stub.stop());
beforeEach(() => stub.reset());
afterEach(async () => {
  vi.useRealTimers();
  // every test closes its subscribers; wait for the server to see the connections end so tests do not share them
  await vi.waitFor(() => expect(stub.sseClientCount).toBe(0), { timeout: 2000, interval: 5 });
});

const watch = () => `${stub.url}/api/v1/events`;
const until = (check: () => boolean, ms = 3000) => vi.waitFor(() => expect(check()).toBe(true), { timeout: ms, interval: 5 });

// open subscribes and records events and state changes; the caller closes the handle.
function open(options: Partial<Parameters<typeof subscribe>[1]> = {}) {
  const events: SseEvent[] = [];
  const states: SseState[] = [];
  const handle = subscribe(watch(), {
    backoff: { initialMs: 10, maxMs: 40, jitter: 0 },
    ...options,
    onEvent: (event) => {
      events.push(event);
      return options.onEvent?.(event);
    },
    onStateChange: (state, failure) => {
      states.push(state);
      options.onStateChange?.(state, failure);
    },
  });
  return { handle, events, states };
}

test('events arrive typed with id, event and data; the type defaults to message', async () => {
  const { handle, events, states } = open();
  await until(() => stub.sseClientCount === 1);
  stub.publish('created', '{"n":1}');
  stub.writeRaw('data: no type\n\n');
  await until(() => events.length === 2);
  expect(events[0]).toEqual({ id: '1', event: 'created', data: '{"n":1}' });
  expect(events[1]).toEqual({ id: '1', event: 'message', data: 'no type' });
  expect(states).toContain('open');
  expect(handle.lastEventId).toBe('1');
  handle.close();
  expect(handle.state).toBe('closed');
});

test('multi-line data, CRLF, a leading BOM, comments and fields split across chunks are handled', async () => {
  const { handle, events } = open();
  await until(() => stub.sseClientCount === 1);
  stub.publish('multi', 'line one\nline two\nline three');
  stub.writeRaw(': a comment, ignored\r\n\r\n');
  stub.writeRaw('id: 40\r\nevent: crlf\r\ndata: windows\r\n\r\n');
  stub.writeRaw('da');
  await new Promise((resolve) => setTimeout(resolve, 20));
  stub.writeRaw('ta: split ac');
  await new Promise((resolve) => setTimeout(resolve, 20));
  stub.writeRaw('ross chunks\n\nid: 41\nev');
  await new Promise((resolve) => setTimeout(resolve, 20));
  stub.writeRaw('ent: tail\ndata: end\n\n');
  await until(() => events.length === 4);
  expect(events.map((e) => [e.event, e.data])).toEqual([
    ['multi', 'line one\nline two\nline three'],
    ['crlf', 'windows'],
    ['message', 'split across chunks'],
    ['tail', 'end'],
  ]);
  expect(events[2].id).toBe('40');
  expect(events[3].id).toBe('41');
  handle.close();
});

test('a leading BOM at the start of the stream is skipped', async () => {
  const chunks = ['﻿data: first\n\n', 'data: second\n\n'];
  const fakeFetch = async () =>
    new Response(
      new ReadableStream({
        start(controller) {
          for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
        },
      }),
      { status: 200, headers: { 'content-type': 'text/event-stream' } },
    );
  const events: SseEvent[] = [];
  const handle = subscribe('http://x.test/watch', { fetch: fakeFetch, backoff: { initialMs: 5000 }, onEvent: (e) => void events.push(e) });
  await until(() => events.length === 2);
  expect(events.map((e) => e.data)).toEqual(['first', 'second']);
  handle.close();
});

test('the Authorization header and Last-Event-ID are sent; a fresh token is read on every attempt', async () => {
  let tokens = 0;
  const { handle } = open({ getToken: () => `token-${++tokens}`, lastEventId: '17' });
  await until(() => stub.sseClientCount === 1);
  expect(stub.last().headers.authorization).toBe('Bearer token-1');
  expect(stub.last().headers['last-event-id']).toBe('17');
  expect(stub.last().headers.accept).toBe('text/event-stream');
  stub.dropSse();
  await until(() => stub.count('/api/v1/events') === 2 && stub.sseClientCount === 1);
  expect(stub.last().headers.authorization).toBe('Bearer token-2');
  handle.close();
});

test('replay: after a server restart the subscriber resumes from Last-Event-ID and misses nothing', async () => {
  const { handle, events } = open({ backoff: { initialMs: 20, maxMs: 40, jitter: 0 } });
  await until(() => stub.sseClientCount === 1);
  for (let i = 1; i <= 3; i++) stub.publish('tick', String(i));
  await until(() => events.length === 3);
  const restarting = stub.restart();
  stub.publish('tick', '4');
  stub.publish('tick', '5');
  await restarting;
  await until(() => events.length === 5, 5000);
  expect(events.map((e) => e.data)).toEqual(['1', '2', '3', '4', '5']);
  expect(stub.requests.filter((r) => r.path === '/api/v1/events').at(-1)?.headers['last-event-id']).toBe('3');
  handle.close();
});

test('a connection dropped mid-event delivers nothing partial and the event is replayed whole', async () => {
  const { handle, events } = open();
  await until(() => stub.sseClientCount === 1);
  stub.publish('tick', 'one');
  await until(() => events.length === 1);
  stub.writeRaw('id: 2\nevent: tick\ndata: par');
  await new Promise((resolve) => setTimeout(resolve, 20));
  stub.events.push({ id: 2, event: 'tick', data: 'partial then whole' });
  stub.dropSse();
  await until(() => events.length === 2, 5000);
  expect(events[1]).toEqual({ id: '2', event: 'tick', data: 'partial then whole' });
  expect(events.map((e) => e.data)).not.toContain('par');
  expect(stub.requests.filter((r) => r.path === '/api/v1/events').at(-1)?.headers['last-event-id']).toBe('1');
  handle.close();
});

test('a slow async consumer still sees every event, in order, one at a time', async () => {
  let running = 0;
  let overlap = false;
  const seen: string[] = [];
  const { handle } = open({
    onEvent: async (event) => {
      running++;
      if (running > 1) overlap = true;
      await new Promise((resolve) => setTimeout(resolve, 2));
      seen.push(event.data);
      running--;
    },
  });
  await until(() => stub.sseClientCount === 1);
  for (let i = 0; i < 60; i++) stub.publish('tick', String(i));
  await until(() => seen.length === 60, 5000);
  expect(overlap).toBe(false);
  expect(seen).toEqual(Array.from({ length: 60 }, (_, i) => String(i)));
  handle.close();
});

test('10,000 events arrive complete and in order', async () => {
  const received: number[] = [];
  const { handle } = open({ onEvent: (event) => void received.push(Number(event.data)) });
  await until(() => stub.sseClientCount === 1);
  for (let i = 0; i < 10_000; i++) stub.publish('tick', String(i));
  await until(() => received.length === 10_000, 15_000);
  expect(received.every((value, index) => value === index)).toBe(true);
  handle.close();
});

test.each([
  [401, 'unauthorized'],
  [403, 'forbidden'],
  [404, 'http'],
] as const)('a %i is terminal: no retry loop, state failed with reason %s', async (status, reason) => {
  stub.failNext('/api/v1/events', status);
  const errors: unknown[] = [];
  const { handle, states } = open({ onError: (e) => void errors.push(e) });
  await until(() => handle.state === 'failed');
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(stub.count('/api/v1/events')).toBe(1);
  expect(handle.failure).toMatchObject({ reason, status });
  expect(states).toEqual(['failed']);
  expect(errors).toHaveLength(1);
});

test('a 401 because the token is missing is terminal; a good token connects', async () => {
  stub.sseRequireToken = true;
  const refused = open();
  await until(() => refused.handle.state === 'failed');
  expect(refused.handle.failure?.reason).toBe('unauthorized');
  const accepted = open({ getToken: () => VALID_TOKEN });
  await until(() => accepted.handle.state === 'open');
  accepted.handle.close();
});

test.each([500, 503, 429, 408])('a %i is retried and the stream then opens', async (status) => {
  stub.retryAfterSeconds = undefined;
  stub.failNext('/api/v1/events', status);
  const errors: unknown[] = [];
  const { handle } = open({ onError: (e) => void errors.push(e) });
  await until(() => handle.state === 'open');
  expect(stub.count('/api/v1/events')).toBe(2);
  expect(errors).toHaveLength(1);
  handle.close();
});

test('a network failure retries until the server is back', async () => {
  const port = Number(new URL(stub.url).port);
  await stub.stop();
  const { handle, states } = open();
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(states).toContain('reconnecting');
  await stub.start(port);
  await until(() => handle.state === 'open', 5000);
  handle.close();
});

const streamOf = (text: string) => new Response(text, { headers: { 'content-type': 'text/event-stream' } });
const quick = { initialMs: 1, maxMs: 2, jitter: 0 };

test('a consumer that fails on one event still gets the ones that came with it', async () => {
  const log = [1, 2, 3, 4];
  const asked: Array<string | null> = [];
  const seen: string[] = [];
  const errors: unknown[] = [];
  const handle = subscribe('http://x.test/watch', {
    backoff: quick,
    fetch: async (_, init) => {
      const last = new Headers(init?.headers).get('last-event-id');
      asked.push(last);
      return streamOf(
        log
          .filter((id) => id > Number(last))
          .map((id) => `id: ${id}\ndata: ${id}\n\n`)
          .join(''),
      );
    },
    onEvent: (event) => {
      seen.push(event.data);
      if (event.data === '2') throw new Error('the consumer failed');
    },
    onError: (error) => errors.push(error),
  });
  await until(() => asked.length >= 3);
  handle.close();
  expect(seen).toEqual(['1', '2', '3', '4']);
  expect(asked.slice(0, 3)).toEqual([null, '2', '4']);
  expect(errors).toHaveLength(1);
});

test('a 401 renews the credential once before it ends the session, as a request does', async () => {
  for (const renewed of ['good', 'still-refused']) {
    const refresh = vi.fn(() => renewed);
    const session = createSession({ store: createMemoryTokenStore(), refresh });
    await session.authenticate('old');
    const used: Array<string | null> = [];
    const handle = subscribe('http://x.test/watch', {
      session,
      backoff: quick,
      fetch: async (_, init) => {
        used.push(new Headers(init?.headers).get('authorization'));
        return used.at(-1) === 'Bearer good' ? streamOf('id: 1\ndata: hello\n\n') : new Response('{}', { status: 401 });
      },
      onEvent: () => handle.close(),
    });
    await until(() => handle.state === 'closed' || handle.state === 'failed');
    expect(used).toEqual(['Bearer old', `Bearer ${renewed}`]);
    expect(refresh).toHaveBeenCalledOnce();
    expect(session.getSnapshot().state).toBe(renewed === 'good' ? 'authenticated' : 'expired');
  }
});

test('a response that is not an event stream, and a 204, end the subscription instead of looping', async () => {
  stub.sseContentType = 'text/html';
  const html = open();
  await until(() => html.handle.state === 'failed');
  expect(html.handle.failure?.reason).toBe('protocol');
  expect(stub.count('/api/v1/events')).toBe(1);

  const none = subscribe('http://x.test/watch', { fetch: async () => new Response(null, { status: 204 }), onEvent: () => undefined });
  await until(() => none.state === 'failed');
  expect(none.failure).toMatchObject({ reason: 'http', status: 204 });
});

test('a fetch that cannot stream (no response body) fails as unsupported so the caller can poll', async () => {
  const fake = async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'text/event-stream' }), body: null }) as unknown as Response;
  const handle = subscribe('http://x.test/watch', { fetch: fake, onEvent: () => undefined });
  await until(() => handle.state === 'failed');
  expect(handle.failure?.reason).toBe('unsupported');
});

test('close() ends the connection within 100 ms and an abort signal does the same', async () => {
  const a = open();
  await until(() => stub.sseClientCount === 1);
  const started = performance.now();
  a.handle.close();
  await until(() => stub.sseClientCount === 0, 1000);
  expect(performance.now() - started).toBeLessThan(100);
  expect(a.handle.state).toBe('closed');

  const controller = new AbortController();
  const b = open({ signal: controller.signal });
  await until(() => stub.sseClientCount === 1);
  const abortedAt = performance.now();
  controller.abort();
  await until(() => stub.sseClientCount === 0, 1000);
  expect(performance.now() - abortedAt).toBeLessThan(100);
  expect(b.handle.state).toBe('closed');

  const already = new AbortController();
  already.abort();
  const c = open({ signal: already.signal });
  expect(c.handle.state).toBe('closed');
  expect(stub.count('/api/v1/events')).toBe(2);
});

test('close() during the reconnect delay stops the reconnect', async () => {
  stub.failNext('/api/v1/events', 503, 503, 503);
  const { handle } = open({ backoff: { initialMs: 5000, maxMs: 5000, jitter: 0 } });
  await until(() => handle.state === 'reconnecting');
  handle.close();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(stub.count('/api/v1/events')).toBe(1);
  expect(handle.state).toBe('closed');
});

test('a silent connection is dropped after the heartbeat timeout and reconnected; heartbeats keep it alive', async () => {
  const quiet = open({ heartbeatTimeoutMs: 60 });
  await until(() => stub.count('/api/v1/events') >= 2, 3000);
  quiet.handle.close();
  await until(() => stub.sseClientCount === 0, 1000);

  stub.reset();
  stub.sseHeartbeatMs = 15;
  const alive = open({ heartbeatTimeoutMs: 60 });
  await until(() => alive.handle.state === 'open');
  await new Promise((resolve) => setTimeout(resolve, 250));
  expect(stub.count('/api/v1/events')).toBe(1);
  alive.handle.close();
});

test('the server retry: field sets the reconnect delay', async () => {
  stub.sseRetryMs = 30;
  const { handle } = open({ backoff: { initialMs: 5000, maxMs: 5000, jitter: 0 } });
  await until(() => stub.sseClientCount === 1);
  const dropped = performance.now();
  stub.dropSse();
  await until(() => stub.count('/api/v1/events') === 2 && stub.sseClientCount === 1, 2000);
  expect(performance.now() - dropped).toBeLessThan(1500);
  handle.close();
});

test('Retry-After on a 429 delays the reconnect beyond the backoff step', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  const attempts: number[] = [];
  let first = true;
  const handle = subscribe('http://x.test/watch', {
    backoff: { initialMs: 10, maxMs: 30_000, jitter: 0 },
    fetch: async () => {
      attempts.push(Date.now());
      if (first) {
        first = false;
        return new Response('slow down', { status: 429, headers: { 'Retry-After': '2' } });
      }
      return new Response(new ReadableStream(), { status: 200, headers: { 'content-type': 'text/event-stream' } });
    },
    onEvent: () => undefined,
  });
  await vi.advanceTimersByTimeAsync(1900);
  expect(attempts).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(200);
  expect(attempts).toHaveLength(2);
  handle.close();
});

test('backoff delays stay inside the jittered, capped bounds under fake timers', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  const attempts: number[] = [];
  const handle = subscribe('http://x.test/watch', {
    backoff: { initialMs: 100, maxMs: 1000, factor: 2, jitter: 0.5, random: () => 0.5 },
    fetch: async () => {
      attempts.push(Date.now());
      throw new TypeError('network down');
    },
    onEvent: () => undefined,
  });
  await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(20_000);
  handle.close();
  const gaps = attempts.slice(1).map((t, i) => t - attempts[i]);
  // random 0.5 with jitter 0.5 shaves a quarter: 75, 150, 300, 600, 750 (the 1000 cap), 750 ...
  expect(gaps.slice(0, 6)).toEqual([75, 150, 300, 600, 750, 750]);
});

test('backoffDelay is exponential, capped, and jittered inside [capped * (1 - jitter), capped]', () => {
  const options = { initialMs: 100, maxMs: 1000, factor: 2, jitter: 0.5 };
  expect(backoffDelay(0, options, () => 0)).toBe(100);
  expect(backoffDelay(3, options, () => 0)).toBe(800);
  expect(backoffDelay(4, options, () => 0)).toBe(1000);
  expect(backoffDelay(50, options, () => 0)).toBe(1000);
  expect(backoffDelay(4, options, () => 1)).toBe(500);
  for (let i = 0; i < 200; i++) {
    const d = backoffDelay(5, options);
    expect(d).toBeGreaterThanOrEqual(500);
    expect(d).toBeLessThanOrEqual(1000);
  }
  expect(backoffDelay(2, { initialMs: 10, jitter: 0 })).toBe(40);
  expect(backoffDelay(-3, { initialMs: 10, jitter: 0 })).toBe(10);
  expect(backoffDelay(0)).toBeGreaterThanOrEqual(250);
});

test('the request adds no header beyond Accept, Authorization and Last-Event-ID, so a CORS preflight asks for only those', async () => {
  // A request header outside that set (Cache-Control was one) must be named by the server's
  // Access-Control-Allow-Headers or the webview never sends the stream request (found in the Tauri webview probe).
  const seen: string[][] = [];
  const spy = (url: string, init: RequestInit) => {
    seen.push(
      Object.keys(init.headers as Record<string, string>)
        .map((k) => k.toLowerCase())
        .sort(),
    );
    return fetch(url, init);
  };
  const { handle } = open({ getToken: () => VALID_TOKEN, lastEventId: '3', fetch: spy });
  await until(() => stub.sseClientCount === 1);
  expect(seen[0]).toEqual(['accept', 'authorization', 'last-event-id']);
  handle.close();
});
