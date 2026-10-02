import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App';
import type { WatchMessage } from './lib/api';
import { pathOf } from './test/fetch';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); history.replaceState(null, '', '/'); });
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 350)); });
const row = { id: 'selected', kind: 'Issue', title: 'Selected work', status: 'open', blockedBy: 0, unblocks: 0 };
const index = (id: number, node = 'candidate'): WatchMessage => ({ schemaVersion: 1, cursor: id, id, kind: 'search_index', ts: 't', summary: 'search index updated', nodes: [node], nodeCount: 1 });

function fixture() {
  localStorage.setItem('rice.scope', '');
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: true, addEventListener() {}, removeEventListener() {} }));
  const reads: string[] = [];
  let version = 0;
  let holdSearch: Promise<void> | undefined;
  const reply = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = pathOf(input); reads.push(path);
    if (path.startsWith('/api/search')) { await holdSearch; return reply({ items: [row] }); }
    if (path.startsWith('/api/similar')) return reply({ items: [{ item: { ...row, id: 'match', title: version ? 'New vector match' : 'Old vector match' }, score: 1 }] });
    if (path.startsWith('/api/context/')) return reply({ item: row, blockers: [], related: [], links: [], steps: [], gather: [] });
    if (path.startsWith('/api/events')) return reply({ events: [] });
    if (path.startsWith('/api/stats')) return reply({ scope: '', total: 1, frontierSize: 1, blocked: 0, openWork: [], byScope: [], byKind: [], byStatus: [], errorBudgets: [] });
    if (path === '/api/fleet') return reply({ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } });
    if (path.startsWith('/api/order')) return reply({ ordered: path.includes('kind=Issue') ? [row] : [], cyclic: [] });
    if (path.startsWith('/api/frontier')) return reply({ items: [row] });
    if (path === '/api/config') return reply({ mode: 'solo', sources: [] });
    return reply({ items: [] });
  }));
  let source: { onmessage: ((event: { data: string }) => void) | null; onerror?: () => void; onopen?: () => void };
  vi.stubGlobal('EventSource', class {
    onmessage: ((event: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  return { ...render(<App />), reads, push: (data: unknown) => act(() => { version++; source.onmessage?.({ data: typeof data === 'string' ? data : JSON.stringify(data) }); }), reconnect: () => act(() => { source.onerror?.(); source.onopen?.(); }), hold: (promise: Promise<void>) => { holdSearch = promise; } };
}

test('complete index burst refreshes selected Similar without unrelated finite reads', async () => {
  const f = fixture(); fireEvent.click(await screen.findByText('Selected work')); await screen.findByText('Old vector match'); await settle();
  const before = f.reads.length; f.push(index(1)); f.push(index(2, 'second candidate'));
  await screen.findByText('New vector match'); await settle();
  expect(f.reads.slice(before)).toEqual(['/api/similar?id=selected&k=8']);
});

test.each(['search ready', 'search pending', 'palette ready', 'palette pending'])('index leaves %s lexical requests untouched', async (mode) => {
  if (mode.startsWith('search')) history.replaceState(null, '', '#/search?q=needle');
  const f = fixture(); await screen.findByText('Selected work'); await settle();
  let release: () => void = () => {};
  if (mode.endsWith('pending')) f.hold(new Promise((resolve) => { release = resolve; }));
  if (mode.startsWith('palette')) {
    fireEvent.click(screen.getByRole('button', { name: /Search items, repos, people/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Command palette' });
    fireEvent.change(within(dialog).getByPlaceholderText(/Search items/), { target: { value: 'needle' } });
  } else if (mode.endsWith('pending')) {
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'next needle' } });
    fireEvent.submit(screen.getByRole('search'));
  }
  await act(async () => {}); if (!mode.endsWith('pending')) await settle();
  const before = f.reads.filter((path) => path.startsWith('/api/search')).length;
  f.push(index(1)); await settle();
  expect(f.reads.filter((path) => path.startsWith('/api/search'))).toHaveLength(before);
  await act(async () => release());
});

test.each(['missing', 'empty', 'mismatch', 'truncated', 'nonstring reference', 'malformed', 'bootstrap', 'reset', 'reconnect'])('%s index/recovery retains conservative shell reconciliation', async (mode) => {
  const f = fixture(); fireEvent.click(await screen.findByText('Selected work')); await screen.findByText('Old vector match'); await settle();
  const before = f.reads.filter((path) => path.startsWith('/api/stats')).length;
  if (mode === 'reconnect') f.reconnect();
  else f.push(mode === 'malformed' ? '{' : { ...index(1), ...(mode === 'missing' ? { nodes: undefined, nodeCount: undefined } : mode === 'empty' ? { nodes: [], nodeCount: 0 } : mode === 'mismatch' ? { nodeCount: 2 } : mode === 'truncated' ? { truncated: true } : mode === 'nonstring reference' ? { nodes: [7] } : mode === 'bootstrap' || mode === 'reset' ? { kind: mode } : {}) });
  await settle(); expect(f.reads.filter((path) => path.startsWith('/api/stats')).length).toBeGreaterThan(before);
});
