import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { PublicStatusPage } from './PublicStatusPage';

class PublicEventSource {
  static instances: PublicEventSource[] = [];
  onerror: (() => void) | null = null;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  listeners = new Map<string, (event: MessageEvent<string>) => void>();
  readyState = 1;
  close = vi.fn();
  constructor(readonly url: string) { PublicEventSource.instances.push(this); }
  addEventListener(kind: string, listener: (event: MessageEvent<string>) => void) { this.listeners.set(kind, listener); }
  send(status: unknown) { this.listeners.get('status')?.(new MessageEvent('status', { data: JSON.stringify(status) })); }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  PublicEventSource.instances = [];
});

test('temporary recovery failures retry with capped backoff until success and keep the last snapshot', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('EventSource', PublicEventSource);
  let calls = 0;
  const fetch = vi.fn(async (_input: Request) => {
    calls++;
    if (calls > 1 && calls < 9) return new Response('{}', { status: 503 });
    return new Response(JSON.stringify({ services: [{ title: 'Public API', status: calls === 1 ? 'operational' : 'recovered' }], incidents: [] }));
  });
  vi.stubGlobal('fetch', fetch);
  const view = render(<PublicStatusPage />);
  await act(async () => {});
  await act(async () => PublicEventSource.instances[0].onerror?.());
  expect(screen.getByText('operational')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toBeInTheDocument();
  for (const delay of [1000, 2000, 4000, 8000, 16000, 30000, 30000]) {
    const before = calls;
    await act(async () => { await vi.advanceTimersByTimeAsync(delay - 1); });
    expect(calls).toBe(before);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(calls).toBe(before + 1);
  }
  expect(screen.getByText('recovered')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(vi.getTimerCount()).toBe(0);
  await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
  expect(fetch).toHaveBeenCalledTimes(9);
  view.unmount();
});

test('a pushed snapshot aborts an older read and prevents its delayed result from replacing it', async () => {
  vi.stubGlobal('EventSource', PublicEventSource);
  let resolve!: (response: Response) => void;
  const old = new Promise<Response>((r) => { resolve = r; });
  const fetch = vi.fn((_input: Request) => old);
  vi.stubGlobal('fetch', fetch);
  const view = render(<PublicStatusPage />);
  await act(async () => {});
  act(() => PublicEventSource.instances[0].send({ services: [{ title: 'Public API', status: 'fresh push' }], incidents: [] }));
  expect(fetch.mock.calls[0][0].signal.aborted).toBe(true);
  await act(async () => resolve(new Response(JSON.stringify({ services: [{ title: 'Public API', status: 'older GET' }], incidents: [] }))));
  expect(screen.getByText('fresh push')).toBeInTheDocument();
  expect(screen.queryByText('older GET')).not.toBeInTheDocument();
  view.unmount();
});

test('reconnect snapshot cancels failed-read retries and unmount cancels later recovery', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('EventSource', PublicEventSource);
  const fetch = vi.fn(async (_input: Request) => new Response('{}', { status: 503 }));
  vi.stubGlobal('fetch', fetch);
  const view = render(<PublicStatusPage />);
  await act(async () => {});
  expect(vi.getTimerCount()).toBe(1);
  act(() => PublicEventSource.instances[0].send({ services: [], incidents: [] }));
  expect(screen.getByText('No public services are configured.')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(vi.getTimerCount()).toBe(0);
  await act(async () => PublicEventSource.instances[0].onerror?.());
  expect(vi.getTimerCount()).toBe(1);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
  expect(PublicEventSource.instances[0].close).toHaveBeenCalledOnce();
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('malformed or private frames reconcile only the public endpoint', async () => {
  vi.stubGlobal('EventSource', PublicEventSource);
  const fetch = vi.fn(async (_input: Request) => new Response(JSON.stringify({ services: [{ title: 'Public API', status: 'from GET' }], incidents: [] })));
  vi.stubGlobal('fetch', fetch);
  const view = render(<PublicStatusPage />);
  await screen.findByText('from GET');
  const es = PublicEventSource.instances[0];
  for (const invalid of [null, { services: [], incidents: [], cursor: 42 }, { services: [{ status: 'private', id: 'secret-id' }], incidents: [] }, { services: [{ title: 42, status: 'private' }], incidents: [] }, { services: null, incidents: [] }]) {
    await act(async () => es.send(invalid));
  }
  await act(async () => es.listeners.get('status')?.(new MessageEvent('status', { data: 'not json' })));
  await act(async () => es.onmessage?.(new MessageEvent('message', { data: 'private event' })));
  expect(fetch).toHaveBeenCalledTimes(8);
  expect(fetch.mock.calls.every(([request]) => new URL(request.url).pathname === '/api/status/public')).toBe(true);
  expect(screen.queryByText('private')).not.toBeInTheDocument();
  view.unmount();
});

test('oversized invalidation replaces a pending read with a fresh public GET and cleanup aborts it', async () => {
  vi.stubGlobal('EventSource', PublicEventSource);
  const fetch = vi.fn((_input: Request) => new Promise<Response>(() => {}));
  vi.stubGlobal('fetch', fetch);
  const view = render(<PublicStatusPage />);
  await act(async () => {});
  act(() => PublicEventSource.instances[0].listeners.get('invalidate')?.(new MessageEvent('invalidate', { data: '{}' })));
  await act(async () => {});
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[0][0].signal.aborted).toBe(true);
  view.unmount();
  expect(fetch.mock.calls[1][0].signal.aborted).toBe(true);
});

test('a malformed push supersedes a pending snapshot rather than losing its refresh turn', async () => {
  vi.stubGlobal('EventSource', PublicEventSource);
  let resolve!: (response: Response) => void;
  const old = new Promise<Response>((r) => { resolve = r; });
  const fetch = vi.fn((_input: Request) => old)
    .mockReturnValueOnce(old)
    .mockResolvedValueOnce(new Response(JSON.stringify({ services: [{ title: 'Public API', status: 'fresh recovery' }], incidents: [] })));
  vi.stubGlobal('fetch', fetch);
  const view = render(<PublicStatusPage />);
  await act(async () => {});
  await act(async () => PublicEventSource.instances[0].send({ invalid: 'new state needs reconciliation' }));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[0][0].signal.aborted).toBe(true);
  await act(async () => resolve(new Response(JSON.stringify({ services: [{ title: 'Public API', status: 'stale response' }], incidents: [] }))));
  expect(screen.getByText('fresh recovery')).toBeInTheDocument();
  expect(screen.queryByText('stale response')).not.toBeInTheDocument();
  view.unmount();
});

test('terminal recovery errors stop automatic retry and never request private data', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('EventSource', PublicEventSource);
  const fetch = vi.fn(async (_input: Request) => new Response('{}', { status: 403 }));
  vi.stubGlobal('fetch', fetch);
  const view = render(<PublicStatusPage />);
  await act(async () => {});
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(vi.getTimerCount()).toBe(0);
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(fetch).toHaveBeenCalledTimes(1);
  view.unmount();
});

test('a network failure recovers without EventSource and leaves no idle timer', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('EventSource', undefined);
  const fetch = vi.fn((_input: Request): Promise<Response> => Promise.reject(new TypeError('network unavailable')))
    .mockRejectedValueOnce(new TypeError('network unavailable'))
    .mockResolvedValueOnce(new Response(JSON.stringify({ services: [], incidents: [] })));
  vi.stubGlobal('fetch', fetch);
  const view = render(<PublicStatusPage />);
  await act(async () => {});
  expect(screen.getByRole('alert')).toBeInTheDocument();
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByText('No public services are configured.')).toBeInTheDocument();
  expect(vi.getTimerCount()).toBe(0);
  view.unmount();
});

test('permanently closed streams reconnect with capped backoff while native connecting streams stay browser-owned', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('EventSource', PublicEventSource);
  const fetch = vi.fn(async (_input: Request) => new Response(JSON.stringify({ services: [{ title: 'Public API', status: 'from GET' }], incidents: [] })));
  vi.stubGlobal('fetch', fetch);
  const view = render(<PublicStatusPage />);
  await act(async () => {});
  const first = PublicEventSource.instances[0];
  first.readyState = 0;
  await act(async () => first.onerror?.());
  expect(vi.getTimerCount()).toBe(0);
  for (const delay of [1000, 2000, 4000, 8000, 16000, 30000, 30000]) {
    const stream = PublicEventSource.instances.at(-1)!;
    stream.readyState = 2;
    await act(async () => stream.onerror?.());
    const before = PublicEventSource.instances.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(delay - 1); });
    expect(PublicEventSource.instances).toHaveLength(before);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(PublicEventSource.instances).toHaveLength(before + 1);
  }
  act(() => PublicEventSource.instances.at(-1)!.send({ services: [{ title: 'Public API', status: 'live again' }], incidents: [] }));
  act(() => first.send({ services: [{ title: 'Public API', status: 'obsolete stream' }], incidents: [] }));
  expect(screen.getByText('live again')).toBeInTheDocument();
  expect(screen.queryByText('obsolete stream')).not.toBeInTheDocument();
  const before = fetch.mock.calls.length;
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(fetch).toHaveBeenCalledTimes(before);
  expect(vi.getTimerCount()).toBe(0);
  view.unmount();
});

test('the public page replaces its published snapshot after a push without private requests', async () => {
  vi.stubGlobal('EventSource', PublicEventSource);
  const fetch = vi.fn(async (_input: Request) => new Response(JSON.stringify({ services: [{ title: 'Public API', status: 'operational' }], incidents: [{ title: 'Published incident', status: 'open' }] })));
  vi.stubGlobal('fetch', fetch);
  const view = render(<PublicStatusPage />);
  await screen.findByText('operational');
  expect(PublicEventSource.instances.map((es) => es.url)).toEqual(['/api/status/public/watch']);
  act(() => PublicEventSource.instances[0].send({ services: [{ title: 'Public API', status: 'degraded' }], incidents: [] }));
  expect(screen.getByText('degraded')).toBeInTheDocument();
  expect(screen.queryByText('operational')).not.toBeInTheDocument();
  expect(screen.queryByText('Published incident')).not.toBeInTheDocument();
  expect(screen.getByText('No public incidents are published.')).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(new URL(fetch.mock.calls[0][0].url).pathname).toBe('/api/status/public');
  view.unmount();
  expect(PublicEventSource.instances[0].close).toHaveBeenCalledOnce();
});
