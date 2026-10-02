import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App';
import { pathOf } from './test/fetch';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); history.replaceState(null, '', '/'); });
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 350)); });

test.each([{}, 7])('malformed index references %j reconcile mounted results without consuming the valid cursor', async (nodes) => {
  localStorage.setItem('rice.scope', '');
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: true, addEventListener() {}, removeEventListener() {} }));
  const reads: string[] = [];
  let refreshed = false;
  const row = () => ({ id: 'selected', kind: 'Issue', title: refreshed ? 'Reconciled work' : 'Selected work', status: 'open', blockedBy: 0, unblocks: 0 });
  const reply = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = pathOf(input); reads.push(path);
    if (path.startsWith('/api/context/')) return reply({ item: row(), blockers: [], related: [], links: [], steps: [], gather: [] });
    if (path.startsWith('/api/similar')) return reply({ items: [{ item: { ...row(), id: 'match', title: 'Stable vector match' }, score: 1 }] });
    if (path.startsWith('/api/events')) return reply({ events: [] });
    if (path.startsWith('/api/stats')) return reply({ scope: '', total: 1, frontierSize: 1, blocked: 0, openWork: [], byScope: [], byKind: [], byStatus: [], errorBudgets: [] });
    if (path === '/api/fleet') return reply({ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } });
    if (path.startsWith('/api/order')) return reply({ ordered: path.includes('kind=Issue') ? [row()] : [], cyclic: [] });
    if (path.startsWith('/api/frontier')) return reply({ items: [row()] });
    if (path === '/api/config') return reply({ mode: 'solo', sources: [] });
    return reply({ items: [] });
  }));
  let source: { onmessage: ((event: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((event: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  const mounted = render(<App />);
  try {
    fireEvent.click(await screen.findByText('Selected work'));
    await screen.findByText('Stable vector match');
    await settle();
    fireEvent.click(screen.getByRole('button', { name: /^Close packet$/ }));
    expect(screen.queryByRole('button', { name: 'Close packet overlay' })).not.toBeInTheDocument();
    const before = reads.filter((path) => path.startsWith('/api/stats')).length;
    const frame = { schemaVersion: 1, cursor: 1, id: 1, kind: 'search_index', ts: 't', summary: 'search index updated', nodes, nodeCount: 1 };
    refreshed = true;
    expect(() => act(() => source!.onmessage?.({ data: JSON.stringify(frame) }))).not.toThrow();
    await within(screen.getByRole('main')).findByText('Reconciled work');
    expect(reads.filter((path) => path.startsWith('/api/stats')).length).toBeGreaterThan(before);

    // Refusing an invalid frame must leave its cursor available to an actual valid delta.
    act(() => source!.onmessage?.({ data: JSON.stringify({ ...frame, kind: 'set-status', nodes: ['selected'], changes: { selected: { status: { old: 'open', new: 'resolved' } } } }) }));
    await within(screen.getByLabelText('Item fields')).findByText('Done');
  } finally {
    mounted.unmount();
  }
});
