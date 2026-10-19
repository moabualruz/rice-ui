import { readFileSync } from 'node:fs';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import * as ts from 'typescript';
import { afterEach, expect, test, vi } from 'vitest';
import { createProductClient } from './client';
import { createExpoTokenStore } from './platformStores';
import { createMemoryTokenStore, createSession } from './session';
import { subscribe } from './sse';
import { useLive } from './useLive';

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

function transport() {
  const connections: { controller: ReadableStreamDefaultController<Uint8Array>; signal: AbortSignal; headers: Headers }[] = [];
  const fetch = vi.fn(
    async (_url: string, init: RequestInit) =>
      new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            connections.push({ controller, signal: init.signal as AbortSignal, headers: new Headers(init.headers) });
          },
        }),
        { headers: { 'content-type': 'text/event-stream' } },
      ),
  );
  return {
    fetch,
    connections,
    push: (index: number, frame: string) => connections[index].controller.enqueue(new TextEncoder().encode(frame)),
    finish: () => {
      for (const connection of connections) connection.controller.close();
    },
  };
}

test('actual Expo-store SDK never reuses a bearer after a failed logout clear', async () => {
  let retained = '';
  let refuseSet = false;
  let rejectClear!: (reason: Error) => void;
  const secureStore = {
    getItemAsync: vi.fn(async () => retained),
    setItemAsync: vi.fn(async (_key: string, value: string) => {
      if (refuseSet) throw new Error('fixture set refusal');
      retained = value;
    }),
    deleteItemAsync: vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectClear = reject;
        }),
    ),
  };
  const session = createSession({ store: createExpoTokenStore(secureStore, 'public-fixture') });
  await session.authenticate('public-user-a');
  const clearing = session.invalidate('anonymous');
  const refused = expect(clearing).rejects.toMatchObject({ code: 'session-storage' });
  expect(await session.getToken()).toBeNull();
  await vi.waitFor(() => expect(secureStore.deleteItemAsync).toHaveBeenCalledOnce());
  rejectClear(new Error('fixture clear refusal'));
  await refused;
  const request = new Request('https://product.test/items');
  await session.authorize(request);
  expect(request.headers.has('Authorization')).toBe(false);
  expect(retained).toBe('public-user-a');
  expect(await session.getToken()).toBeNull();
  expect(secureStore.getItemAsync).not.toHaveBeenCalled();
  refuseSet = true;
  await expect(session.authenticate('public-user-b')).rejects.toMatchObject({ code: 'session-storage' });
  expect(await session.getToken()).toBeNull();
  refuseSet = false;
  await session.authenticate('public-user-b');
  expect(await session.getToken()).toBe('public-user-b');
});

test('a direct SDK stream closes on identity replacement and drops late old events', async () => {
  const wire = transport();
  const session = createSession({ store: createMemoryTokenStore(), refresh: () => 'public-refresh-a' });
  await session.authenticate('public-user-a');
  const event = vi.fn();
  const handle = subscribe('https://product.test/events', { session, fetch: wire.fetch, heartbeatTimeoutMs: 0, onEvent: event });
  try {
    await vi.waitFor(() => expect(wire.fetch).toHaveBeenCalledOnce());
    expect(wire.connections[0].headers.get('Authorization')).toBe('Bearer public-user-a');
    expect(await session.refresh()).toBe(true);
    expect(wire.connections[0].signal.aborted).toBe(false);
    await session.authenticate('public-user-b');
    expect(handle.state).toBe('closed');
    expect(wire.connections[0].signal.aborted).toBe(true);
    wire.push(0, 'id: old-a\ndata: old identity\n\n');
    await Promise.resolve();
    await Promise.resolve();
    expect(event).not.toHaveBeenCalled();
  } finally {
    handle.close();
    wire.finish();
  }
});

test('useLive restarts per identity without old cursors and resumes after logout/login', async () => {
  const wire = transport();
  const session = createSession({ store: createMemoryTokenStore(), refresh: () => 'public-refresh' });
  await session.authenticate('public-user-a');
  const load = vi.fn(async () => session.getSnapshot().epoch);
  const hook = renderHook(() => useLive(load, [], { url: 'https://product.test/events', session, stream: { fetch: wire.fetch, heartbeatTimeoutMs: 0 }, isRelevant: () => false }));
  try {
    await waitFor(() => expect(hook.result.current.state).toBe('open'));
    await act(async () => {
      wire.push(0, 'id: private-a-cursor\ndata: {}\n\n');
    });
    await act(async () => {
      await session.refresh();
    });
    expect(wire.fetch).toHaveBeenCalledOnce();
    await act(async () => session.authenticate('public-user-b'));
    await waitFor(() => expect(wire.fetch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hook.result.current.state).toBe('open'));
    expect(wire.connections[0].signal.aborted).toBe(true);
    expect(wire.connections[1].headers.get('Authorization')).toBe('Bearer public-user-b');
    expect(wire.connections[1].headers.has('Last-Event-ID')).toBe(false);
    await act(async () => session.invalidate('anonymous'));
    expect(hook.result.current.mode).toBe('paused');
    expect(wire.fetch).toHaveBeenCalledTimes(2);
    await act(async () => session.authenticate('public-user-c'));
    await waitFor(() => expect(wire.fetch).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(hook.result.current.state).toBe('open'));
    expect(wire.connections[2].headers.get('Authorization')).toBe('Bearer public-user-c');
    expect(wire.connections[2].headers.has('Last-Event-ID')).toBe(false);
  } finally {
    hook.unmount();
    wire.finish();
  }
});

// Use the actual fixture source with this test's React and SDK, not its separate installed copies.
const source = readFileSync(`${process.cwd()}/../../fixtures/adoption/shared/useItems.ts`, 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const fixtureExports: { useItems?: (baseUrl: string, fetch?: typeof globalThis.fetch) => { rows: unknown[]; live: string; error: string } } = {};
new Function('require', 'exports', compiled)((name: string) => {
  if (name === 'react') return React;
  if (name === '@moabualruz/rice-ui-core') return { createProductClient, subscribe };
  throw new Error(`unexpected fixture dependency: ${name}`);
}, fixtureExports);
const useItems = fixtureExports.useItems;
if (!useItems) throw new Error('actual fixture hook missing');

test('the real adoption hook retains newer SSE data when the initial GET settles late', async () => {
  const pending: ((response: Response) => void)[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise<Response>((resolve) => pending.push(resolve))),
  );
  const wire = transport();
  const hook = renderHook(() => useItems('https://product.test', wire.fetch as typeof fetch));
  try {
    await waitFor(() => expect(hook.result.current.live).toBe('open'));
    await waitFor(() => expect(pending).toHaveLength(2));
    await act(async () => {
      wire.push(0, 'event: items-changed\ndata: {}\n\n');
    });
    await waitFor(() => expect(pending).toHaveLength(3));
    await act(async () => pending[2](json([{ id: 'new-b' }])));
    expect(hook.result.current.rows).toEqual([{ id: 'new-b' }]);
    await act(async () => pending[1](json([{ id: 'old-open' }])));
    expect(hook.result.current.rows).toEqual([{ id: 'new-b' }]);
    await act(async () => pending[0](json([{ id: 'old-a' }])));
    expect(hook.result.current.rows).toEqual([{ id: 'new-b' }]);
  } finally {
    hook.unmount();
    wire.finish();
  }
});

test('the real adoption hook clears a stale request error after SSE recovery', async () => {
  const get = vi
    .fn()
    .mockResolvedValueOnce(json({}, 400))
    .mockResolvedValueOnce(json({}, 400))
    .mockResolvedValue(json([{ id: 'recovered' }]));
  vi.stubGlobal('fetch', get);
  const wire = transport();
  const hook = renderHook(() => useItems('https://product.test', wire.fetch as typeof fetch));
  try {
    await waitFor(() => expect(hook.result.current.live).toBe('open'));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hook.result.current.error).toBe('Product request failed'));
    await act(async () => {
      wire.push(0, 'event: items-changed\ndata: {}\n\n');
    });
    await waitFor(() => expect(hook.result.current.rows).toEqual([{ id: 'recovered' }]));
    expect(get).toHaveBeenCalledTimes(3);
    expect(hook.result.current.error).toBe('');
  } finally {
    hook.unmount();
    wire.finish();
  }
});
