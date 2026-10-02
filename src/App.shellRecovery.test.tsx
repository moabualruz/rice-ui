import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App';
import { pathOf } from './test/fetch';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); history.replaceState(null, '', '/'); });
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 350)); });

function fixture(holdInitialViews = false) {
  localStorage.setItem('rice.scope', '');
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: true, addEventListener() {}, removeEventListener() {} }));
  const reads: string[] = [];
  let changed = false;
  let fail = '';
  let failStatus = 503;
  let releaseViews: (response: Response) => void = () => {};
  const initialViews = holdInitialViews ? new Promise<Response>((resolve) => { releaseViews = resolve; }) : undefined;
  let heldViews = initialViews;
  const reply = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = pathOf(input); reads.push(path);
    if (heldViews && path === '/api/config') { const response = heldViews; heldViews = undefined; return response; }
    if (fail === path) { fail = ''; return new Response('temporarily unavailable', { status: failStatus }); }
    if (path === '/api/config') return reply({ mode: 'solo', sources: [], views: [{ id: 'view:shell', title: changed ? 'Recovered saved view' : 'Initial saved view', op: 'frontier' }] });
    if (path.startsWith('/api/stats')) return reply({ scope: '', total: 0, frontierSize: 0, blocked: 0, openWork: [], byScope: [{ label: 'workspace/shell', n: changed ? 7 : 2 }], byKind: [], byStatus: [], errorBudgets: [] });
    if (path === '/api/fleet') return reply({ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } });
    if (path.startsWith('/api/order')) return reply({ ordered: path === '/api/order?kind=Workspace' ? [{ id: 'workspace/shell', kind: 'Workspace', title: changed ? 'Recovered workspace' : 'Initial workspace', status: 'active', blockedBy: 0, unblocks: 0 }] : path === '/api/order?kind=View' ? [{ id: 'board/shell', kind: 'View', title: changed ? 'Recovered board' : 'Initial board', status: 'active', blockedBy: 0, unblocks: 0 }] : [], cyclic: [] });
    if (path.startsWith('/api/events')) return reply({ events: [] });
    return reply({ items: [] });
  }));
  let source: { onmessage: ((event: { data: string }) => void) | null; onopen?: () => void };
  vi.stubGlobal('EventSource', class {
    onmessage: ((event: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  let cursor = 0;
  const mounted = render(<App />);
  act(() => source.onopen?.());
  return { ...mounted, reads, releaseViews: () => releaseViews(reply({ mode: 'solo', sources: [], views: [{ id: 'view:shell', title: 'Obsolete saved view', op: 'frontier' }] })), change: (path: string, status = 503) => { changed = true; fail = path; failStatus = status; }, push: (kind = 'view', node = 'view:shell') => act(() => {
    cursor++;
    source.onmessage?.({ data: JSON.stringify({ schemaVersion: 1, cursor, id: cursor, kind, ts: 't', summary: 'shell changed', nodes: [node], nodeCount: 1 }) });
  }) };
}

test('a single pushed saved-view refresh recovers from temporary503 without another event', async () => {
  const f = fixture(); await screen.findByText('Initial saved view'); await settle();
  const before = f.reads.filter((path) => path === '/api/config').length;
  f.change('/api/config'); f.push();
  await screen.findByText('Recovered saved view', {}, { timeout: 2000 });
  expect(f.reads.filter((path) => path === '/api/config')).toHaveLength(before + 2);
  await settle(); const idle = f.reads.length; await settle(); expect(f.reads).toHaveLength(idle);
});

test('unmount cancels a failed saved-view refresh before its retry', async () => {
  const f = fixture(); await screen.findByText('Initial saved view'); await settle();
  f.change('/api/config'); f.push(); await settle(); f.unmount();
  const reads = f.reads.length; await settle(); await settle(); expect(f.reads).toHaveLength(reads);
});

test('terminal saved-view errors do not retry or discard accepted rail entries', async () => {
  const f = fixture(); await screen.findByText('Initial saved view'); await settle();
  const before = f.reads.filter((path) => path === '/api/config').length;
  f.change('/api/config', 403); f.push(); await settle(); await settle(); await settle();
  expect(screen.getByText('Initial saved view')).toBeInTheDocument();
  expect(f.reads.filter((path) => path === '/api/config')).toHaveLength(before + 1);
});

test('an older saved-view response cannot replace a later pushed reconciliation', async () => {
  const f = fixture(true); await screen.findByText('Initial board'); await settle();
  f.change(''); f.push(); await screen.findByText('Recovered saved view');
  await act(async () => f.releaseViews()); await settle();
  expect(screen.getByText('Recovered saved view')).toBeInTheDocument();
  expect(screen.queryByText('Obsolete saved view')).toBeNull();
});

test('a pushed workspace refresh recovers its tree after one temporary503', async () => {
  const f = fixture(); await screen.findByRole('treeitem', { name: /Initial workspace/ }); await settle();
  f.change('/api/order?kind=Workspace'); f.push('title_update', 'workspace/shell');
  await screen.findByRole('treeitem', { name: /Recovered workspace/ }, { timeout: 2000 });
});

test('a pushed board refresh recovers the rail after one temporary503', async () => {
  const f = fixture(); await screen.findByText('Initial board'); await settle();
  f.change('/api/order?kind=View'); f.push('title_update', 'board/shell');
  await screen.findByText('Recovered board', {}, { timeout: 2000 });
});

test('a pushed aggregate refresh recovers tree counts after one temporary503', async () => {
  const f = fixture(); await screen.findByRole('treeitem', { name: /Initial workspace/ }); await settle();
  f.change('/api/stats'); f.push('upsert-node', 'issue/shell');
  await waitFor(() => expect(screen.getByRole('treeitem', { name: /^Recovered workspace/ })).toHaveTextContent('7'), { timeout: 2000 });
});
