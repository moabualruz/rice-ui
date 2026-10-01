import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App';
import { pathOf } from './test/fetch';

const at = Date.parse('2026-10-01T00:00:00Z');
const early = 'github:fixture/early', late = 'github:fixture/late';
const initialStats = { scope: '', total: 0, frontierSize: 0, blocked: 0, openWork: [], byScope: [], byKind: [], byStatus: [], staleSources: [], sourceExpiries: [
  { name: early, freshUntil: '2026-10-01T01:00:00Z' },
  { name: late, freshUntil: '2026-10-01T01:00:02Z' },
] };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState(null, '', '/');
});

function fixture(initial: unknown = initialStats) {
  vi.useFakeTimers();
  vi.setSystemTime(at + 3_599_000);
  localStorage.setItem('rice.scope', '');
  history.replaceState(null, '', '/#/Issue');
  let receive: ((event: MessageEvent) => void) | null = null;
  vi.stubGlobal('EventSource', class {
    onopen: (() => void) | null = null;
    onerror = null;
    constructor() { queueMicrotask(() => this.onopen?.()); }
    close() {}
    set onmessage(value: (event: MessageEvent) => void) { receive = value; }
  });
  const urls: string[] = [];
  let current = initial;
  let provider: ((url: string) => Promise<Response>) | undefined;
  let cursor = 100;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = pathOf(input); urls.push(url);
    const reply = (value: unknown) => new Response(JSON.stringify(value));
    if (url.startsWith('/api/stats')) return provider ? provider(url) : current instanceof Response ? current : reply(current);
    if (url.startsWith('/api/config')) return reply({ mode: 'solo', isolation: 'shared', sources: [], views: [], slos: [], workspaces: [], defaultWorkspaces: [] });
    if (url === '/api/fleet') return reply({ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } });
    if (url.startsWith('/api/order')) return reply({ ordered: url.includes('kind=Workspace') ? [{ id: 'workspace/other', kind: 'Workspace', title: 'Other scope', status: 'active', blockedBy: 0, unblocks: 0 }] : [], cyclic: [] });
    if (url.startsWith('/api/events')) return reply({ events: [] });
    return reply({ items: [] });
  }));
  return { urls, change: (next: unknown) => { current = next; }, provider: (next: typeof provider) => { provider = next; }, emit: (kind = 'source_status') => act(() => receive?.(new MessageEvent('message', { data: JSON.stringify({ schemaVersion: 1, cursor: ++cursor, id: cursor, kind, ts: new Date().toISOString(), summary: '' }) }))) };
}

test('shell warning ages staggered Sources strictly after each deadline with no reads or data events', async () => {
  const { urls } = fixture();
  render(<App />);
  await act(async () => {});
  expect(screen.queryByText(/Sync is stale for/)).not.toBeInTheDocument();
  const before = [...urls];
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(screen.queryByText(/Sync is stale for/)).not.toBeInTheDocument();
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(screen.getByText(/Sync is stale for/)).toHaveTextContent(early);
  expect(screen.getByText(/Sync is stale for/)).not.toHaveTextContent(late);
  await act(async () => { await vi.advanceTimersByTimeAsync(1999); });
  expect(screen.getByText(/Sync is stale for/)).not.toHaveTextContent(late);
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(screen.getByText(/Sync is stale for/)).toHaveTextContent(`${early}, ${late}`);
  expect(urls).toEqual(before);
  expect(urls.filter((url) => url === '/api/sources')).toHaveLength(0);
});

test('a Source loaded exactly at its inclusive deadline stays fresh until the next millisecond', async () => {
  const f = fixture();
  vi.setSystemTime(at + 3_600_000);
  render(<App />);
  await act(async () => {});
  expect(screen.queryByText(/Sync is stale for/)).not.toBeInTheDocument();
  const before = [...f.urls];
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(screen.getByText(/Sync is stale for/)).toHaveTextContent(early);
  expect(f.urls).toEqual(before);
});

test('accepted Stats replace recovered and removed Sources and re-arm only their new deadlines', async () => {
  const f = fixture();
  const view = render(<App />);
  await act(async () => {});
  await act(async () => { await vi.advanceTimersByTimeAsync(1001); });
  expect(screen.getByText(/Sync is stale for/)).toHaveTextContent(early);
  f.change({ ...initialStats, sourceExpiries: [{ name: early, freshUntil: '2026-10-01T01:00:10Z' }] });
  f.emit();
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  expect(screen.queryByText(/Sync is stale for/)).not.toBeInTheDocument();
  const before = [...f.urls];
  await act(async () => { await vi.advanceTimersByTimeAsync(1749); });
  expect(screen.queryByText(/Sync is stale for/)).not.toBeInTheDocument();
  await act(async () => { await vi.advanceTimersByTimeAsync(8001); });
  expect(screen.getByText(/Sync is stale for/)).toHaveTextContent(early);
  expect(screen.getByText(/Sync is stale for/)).not.toHaveTextContent(late);
  expect(f.urls).toEqual(before);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});

test('reported failing or stale Sources dominate future deadlines; missing and invalid metadata fail safely', async () => {
  const f = fixture({ ...initialStats, staleSources: [late], sourceExpiries: [{ name: late, freshUntil: '2026-10-01T02:00:00Z' }, { name: early, freshUntil: 'invalid' }] });
  render(<App />);
  await act(async () => {});
  expect(screen.getByText(/Sync is stale for/)).toHaveTextContent(`${late}, ${early}`);
  f.change({ ...initialStats, staleSources: [late], sourceExpiries: undefined });
  f.emit();
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  expect(screen.getByText(/Sync is stale for/)).toHaveTextContent(late);
  expect(screen.getByText(/Sync is stale for/)).not.toHaveTextContent(early);
});

test('a terminal refresh retains accepted deadlines and ages locally without retrying the refused read', async () => {
  const f = fixture();
  render(<App />);
  await act(async () => {});
  f.change(new Response('refused', { status: 403 }));
  f.emit();
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  const before = [...f.urls];
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(screen.getByText(/Sync is stale for/)).toHaveTextContent(`${early}, ${late}`);
  expect(f.urls).toEqual(before);
});

test('scope replacement refuses a late previous-provider Stats result and clears its old expiry timer', async () => {
  const f = fixture();
  render(<App />);
  await act(async () => {});
  let finish: ((response: Response) => void) | undefined;
  f.provider(() => new Promise<Response>((resolve) => { finish = resolve; }));
  f.emit();
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  expect(finish).toBeDefined();
  f.provider(async () => new Response(JSON.stringify({ ...initialStats, scope: 'workspace/other', sourceExpiries: [] })));
  fireEvent.click(screen.getByRole('treeitem', { name: /Other scope/ }));
  await act(async () => {});
  await act(async () => { finish?.(new Response(JSON.stringify({ ...initialStats, staleSources: [early] }))); });
  const before = [...f.urls];
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(screen.queryByText(/Sync is stale for/)).not.toBeInTheDocument();
  expect(f.urls).toEqual(before);
  expect(localStorage.getItem('rice.scope')).toBe('workspace/other');
});

test('Source configuration events reconcile added never-run and removed Sources with only one coalesced Stats read', async () => {
  const f = fixture({ ...initialStats, sourceExpiries: [] });
  render(<App />);
  await act(async () => {});
  const added = 'github:fixture/added';
  const configured = { ...initialStats, staleSources: [added], sourceExpiries: [] };
  f.change(configured);
  const before = [...f.urls];
  f.emit('source_config'); f.emit('source_config');
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  expect(screen.getByText(/Sync is stale for/)).toHaveTextContent(added);
  expect(f.urls.slice(before.length)).toEqual(['/api/stats']);
  f.change({ ...initialStats, staleSources: [], sourceExpiries: [] });
  const afterAdd = [...f.urls];
  f.emit('source_config');
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  expect(screen.queryByText(/Sync is stale for/)).not.toBeInTheDocument();
  expect(f.urls.slice(afterAdd.length)).toEqual(['/api/stats']);
});
