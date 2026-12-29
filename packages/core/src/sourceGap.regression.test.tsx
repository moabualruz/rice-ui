import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { components, paths } from '../test/fixtures/items.paths';
import { createDraftStore, type DraftStorage } from './draftStore';
import { createMemoryTokenStore, createProductClient, createSession, unwrap, useLive } from './index';
import { parseDraft, type WizardDraft } from './wizard';

const timeout = Number(process.env.RICE_UI_TEST_TIMEOUT_MS) || 30_000;
const until = (assertion: () => void) => waitFor(assertion, { timeout });
const snapshot = (name: string): components['schemas']['ItemList'] => ({ items: [{ id: 'item-1', name, version: 1 }], next_page_token: '' });
const response = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });

function inventory(held = false) {
  let value = snapshot('A');
  let active = 0;
  let peak = 0;
  const pending: (() => void)[] = [];
  const fetch = vi.fn((request: Request) => {
    expect(request.url).toBe('https://product.test/api/v1/items');
    expect(request.method).toBe('GET');
    const answer = response(value);
    active++;
    peak = Math.max(peak, active);
    const result = held ? new Promise<Response>((resolve) => pending.push(() => resolve(answer))) : Promise.resolve(answer);
    return result.finally(() => {
      active--;
    });
  });
  return {
    fetch,
    pending,
    set: (name: string) => {
      value = snapshot(name);
    },
    peak: () => peak,
  };
}

const eventUrl = new URL('/events', window.location.origin).href;

function heldStream(expected?: string) {
  const attempts: { resolve: (value: Response) => void; signal: AbortSignal; headers: Headers; controller?: ReadableStreamDefaultController<Uint8Array> }[] = [];
  const bodies = new Set<ReadableStreamDefaultController<Uint8Array>>();
  const fetch = vi.fn((url: string, init: RequestInit) => {
    expect(url).toBe(expected ?? 'https://product.test/events');
    return new Promise<Response>((resolve, reject) => {
      const signal = init.signal as AbortSignal;
      attempts.push({ resolve, signal, headers: new Headers(init.headers) });
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    });
  });
  return {
    attempts,
    fetch,
    open(index: number) {
      const attempt = attempts[index];
      attempt.resolve(
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              attempt.controller = controller;
              bodies.add(controller);
              controller.enqueue(new TextEncoder().encode(': connected\n\n'));
              attempt.signal.addEventListener(
                'abort',
                () => {
                  if (bodies.delete(controller)) controller.close();
                },
                { once: true },
              );
            },
            cancel() {
              if (attempt.controller) bodies.delete(attempt.controller);
            },
          }),
          { headers: { 'content-type': 'text/event-stream' } },
        ),
      );
    },
    push(index: number, frame: string) {
      attempts[index].controller?.enqueue(new TextEncoder().encode(frame));
    },
    finish() {
      for (const controller of bodies) controller.close();
      bodies.clear();
    },
  };
}

const streamOptions = (wire: ReturnType<typeof heldStream>) => ({ fetch: wire.fetch as typeof fetch, heartbeatTimeoutMs: 0 });

test(
  'source correction: public useLive reconciles the first GET-to-registration gap without replay',
  async () => {
    const product = inventory();
    const wire = heldStream();
    const api = createProductClient<paths>({ baseUrl: 'https://product.test', fetch: product.fetch });
    const load = () => api.GET('/api/v1/items').then(unwrap);
    const hook = renderHook(() => useLive(load, [], { url: 'https://product.test/events', stream: streamOptions(wire) }));
    try {
      await until(() => expect(hook.result.current.data).toEqual(snapshot('A')));
      await until(() => expect(wire.attempts).toHaveLength(1));
      expect(hook.result.current.stale).toBe(true);
      expect(product.fetch).toHaveBeenCalledOnce();
      product.set('B');
      await act(async () => wire.open(0));
      await until(() => expect(hook.result.current.data).toEqual(snapshot('B')));
      expect(product.fetch).toHaveBeenCalledTimes(2);
      expect(hook.result.current.state).toBe('open');
      expect(hook.result.current.stale).toBe(false);
      expect(product.peak()).toBe(1);
    } finally {
      hook.unmount();
      expect(wire.attempts[0].signal.aborted).toBe(true);
      wire.finish();
    }
  },
  timeout,
);

test(
  'source correction: first open and event bursts retain one-flight coalescing and the latest GET',
  async () => {
    const product = inventory(true);
    const wire = heldStream();
    const api = createProductClient<paths>({ baseUrl: 'https://product.test', fetch: product.fetch });
    const load = () => api.GET('/api/v1/items').then(unwrap);
    const hook = renderHook(() => useLive(load, [], { url: 'https://product.test/events', stream: streamOptions(wire) }));
    try {
      await until(() => expect(product.pending).toHaveLength(1));
      await until(() => expect(wire.attempts).toHaveLength(1));
      product.set('B');
      await act(async () => wire.open(0));
      expect(product.fetch).toHaveBeenCalledOnce();
      await act(async () => product.pending[0]());
      await until(() => expect(product.pending).toHaveLength(2));
      product.set('C');
      await act(async () => {
        for (let i = 0; i < 5; i++) wire.push(0, `event: update\ndata: ${i}\n\n`);
      });
      expect(product.fetch).toHaveBeenCalledTimes(2);
      await act(async () => product.pending[1]());
      await until(() => expect(product.pending).toHaveLength(3));
      await act(async () => product.pending[2]());
      await until(() => expect(hook.result.current.data).toEqual(snapshot('C')));
      expect(product.fetch).toHaveBeenCalledTimes(3);
      expect(product.peak()).toBe(1);
      expect(hook.result.current.stale).toBe(false);
    } finally {
      hook.unmount();
      wire.finish();
    }
  },
  timeout,
);

test(
  'source correction: a replacement identity reconciles its first open without old data or cursors',
  async () => {
    const product = inventory();
    const wire = heldStream();
    const session = createSession({ store: createMemoryTokenStore(), refresh: () => 'fixture-b-refreshed' });
    await session.authenticate('fixture-a');
    const api = createProductClient<paths>({ baseUrl: 'https://product.test', session, fetch: product.fetch });
    const load = () => api.GET('/api/v1/items').then(unwrap);
    const seen: { epoch: number; name: string | undefined }[] = [];
    const hook = renderHook(() => {
      const result = useLive(load, [], { session, url: 'https://product.test/events', stream: streamOptions(wire), isRelevant: () => false });
      seen.push({ epoch: session.getSnapshot().epoch, name: result.data?.items[0]?.name });
      return result;
    });
    try {
      await until(() => expect(hook.result.current.data).toEqual(snapshot('A')));
      await until(() => expect(wire.attempts).toHaveLength(1));
      await act(async () => wire.open(0));
      await until(() => expect(hook.result.current.state).toBe('open'));
      await act(async () => wire.push(0, 'id: identity-a-cursor\ndata: {}\n\n'));
      product.set('B initial');
      await act(async () => session.authenticate('fixture-b'));
      await until(() => expect(wire.attempts).toHaveLength(2));
      await until(() => expect(hook.result.current.data).toEqual(snapshot('B initial')));
      const epoch = session.getSnapshot().epoch;
      expect(seen.filter((value) => value.epoch === epoch).some((value) => value.name === 'A')).toBe(false);
      expect(wire.attempts[0].signal.aborted).toBe(true);
      expect(wire.attempts[1].headers.get('Authorization')).toBe('Bearer fixture-b');
      expect(wire.attempts[1].headers.has('Last-Event-ID')).toBe(false);
      expect(hook.result.current.stale).toBe(true);
      product.set('B latest');
      await act(async () => wire.open(1));
      await until(() => expect(hook.result.current.data).toEqual(snapshot('B latest')));
      expect(hook.result.current.stale).toBe(false);
      await act(async () => session.refresh());
      expect(wire.fetch).toHaveBeenCalledTimes(2);
      expect(wire.attempts[1].signal.aborted).toBe(false);
    } finally {
      hook.unmount();
      wire.finish();
    }
  },
  timeout,
);

const draft = (name: string): WizardDraft => ({ version: 1, index: 0, reached: 0, values: { name } });

function backingDraft() {
  let persisted: string | null = JSON.stringify(draft('A'));
  let refused = true;
  expect(parseDraft(persisted)).toEqual(draft('A'));
  const getItem = vi.fn<DraftStorage['getItem']>(() => persisted);
  const storage: DraftStorage = {
    getItem,
    async setItem(_key, value) {
      if (refused) throw new Error('full storage');
      persisted = value;
    },
    async removeItem() {
      if (refused) throw new Error('refused removal');
      persisted = null;
    },
  };
  return {
    storage,
    getItem,
    persisted: () => persisted,
    recover: () => {
      refused = false;
    },
  };
}

test('source correction: an unmutated DraftStore reads its valid existing backing draft', async () => {
  const backing = backingDraft();
  const store = createDraftStore('draft', backing.storage);
  expect(await store.load()).toEqual(draft('A'));
  expect(backing.getItem).toHaveBeenCalledOnce();
  expect(store.degraded).toBe(false);
});

test('source correction: refused save keeps the newer draft despite readable stale storage', async () => {
  const backing = backingDraft();
  const store = createDraftStore('draft', backing.storage);
  expect(await store.load()).toEqual(draft('A'));
  await store.save(draft('B'));
  expect(store.degraded).toBe(true);
  expect(parseDraft(await backing.storage.getItem('draft'))).toEqual(draft('A'));
  expect(await store.load()).toEqual(draft('B'));
});

test('source correction: refused clear retains its tombstone despite readable stale storage', async () => {
  const backing = backingDraft();
  const store = createDraftStore('draft', backing.storage);
  expect(await store.load()).toEqual(draft('A'));
  await store.clear();
  expect(store.degraded).toBe(true);
  expect(parseDraft(await backing.storage.getItem('draft'))).toEqual(draft('A'));
  expect(await store.load()).toBeUndefined();
});

test('source correction: a held old read cannot beat local mutation and later queued persistence recovers', async () => {
  const backing = backingDraft();
  let release!: (value: string) => void;
  backing.getItem.mockImplementationOnce(
    () =>
      new Promise<string>((resolve) => {
        release = resolve;
      }),
  );
  const store = createDraftStore('draft', backing.storage);
  const loading = store.load();
  await store.save(draft('B'));
  await store.clear();
  release(JSON.stringify(draft('A')));
  expect(await loading).toBeUndefined();
  backing.recover();
  await store.save(draft('C'));
  expect(await store.load()).toEqual(draft('C'));
  expect(parseDraft(backing.persisted())).toEqual(draft('C'));
  expect(await createDraftStore('draft', backing.storage).load()).toEqual(draft('C'));
  expect(store.degraded).toBe(true);
});

function deviceActivity() {
  let active = true;
  let notify!: () => void;
  return {
    isActive: () => active,
    subscribe(listener: () => void) {
      notify = listener;
      return () => undefined;
    },
    set(value: boolean) {
      active = value;
      notify();
    },
  };
}

test('waking keeps the old snapshot stale until a new read succeeds', async () => {
  const wire = heldStream(eventUrl);
  const activity = deviceActivity();
  let finish!: (value: string) => void;
  const pending = new Promise<string>((resolve) => (finish = resolve));
  const load = vi.fn(async () => 'old');
  const hook = renderHook(() => useLive(load, [], { url: eventUrl, activity, stream: streamOptions(wire) }));
  try {
    expect(hook.result.current.stale).toBe(false);
    await waitFor(() => expect(wire.attempts).toHaveLength(1));
    await act(async () => wire.open(0));
    expect(hook.result.current.stale).toBe(false);
    act(() => activity.set(false));
    expect(hook.result.current.stale).toBe(true);
    load.mockImplementation(() => pending);
    await act(async () => activity.set(true));
    await act(async () => wire.open(1));
    expect(hook.result.current.state).toBe('open');
    expect(hook.result.current.data).toBe('old');
    expect(hook.result.current.stale).toBe(true);
    await act(async () => finish('new'));
    expect(hook.result.current.data).toBe('new');
    expect(hook.result.current.stale).toBe(false);
  } finally {
    hook.unmount();
    wire.finish();
  }
});

test('a read started before disconnection cannot finish recovery on reconnect', async () => {
  const wire = heldStream(eventUrl);
  const load = vi.fn(async () => 'initial');
  const stream = { ...streamOptions(wire), backoff: { initialMs: 1 } };
  const hook = renderHook(() => useLive(load, [], { url: eventUrl, stream }));
  try {
    await waitFor(() => expect(wire.attempts).toHaveLength(1));
    await act(async () => wire.open(0));
    let finish!: (value: string) => void;
    load.mockImplementation(() => new Promise<string>((resolve) => (finish = resolve)));
    act(() => hook.result.current.refresh());
    await act(async () => wire.finish());
    await waitFor(() => expect(wire.attempts).toHaveLength(2));
    await act(async () => wire.open(1));
    expect(hook.result.current.stale).toBe(true);
    await act(async () => finish('earlier'));
    expect(hook.result.current.stale).toBe(true);
    await act(async () => finish('later'));
    expect(hook.result.current.data).toBe('later');
    expect(hook.result.current.stale).toBe(false);
  } finally {
    hook.unmount();
    wire.finish();
  }
});

test.each([undefined, '/events'])('waking without live events leaves normal loading unchanged (%s)', async (url) => {
  const activity = deviceActivity();
  const load = vi.fn(async () => 'current');
  const hook = renderHook(() => useLive(load, [], { url, activity, polling: 'always' }));
  try {
    await waitFor(() => expect(hook.result.current.data).toBe('current'));
    act(() => activity.set(false));
    let finish!: (value: string) => void;
    load.mockImplementation(() => new Promise<string>((resolve) => (finish = resolve)));
    act(() => activity.set(true));
    expect(hook.result.current.stale).toBe(false);
    await act(async () => finish('new'));
    expect(hook.result.current.data).toBe('new');
  } finally {
    hook.unmount();
  }
});
