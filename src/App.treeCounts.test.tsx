import { act, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App';
import { pathOf } from './test/fetch';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); history.replaceState(null, '', '/'); });
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
};
const item = (id: string, kind: string, title: string) => ({ id, kind, title, status: 'open', blockedBy: 0, unblocks: 0 });

test.each(['stats-before-tree', 'tree-before-stats'])('reset derives current tree counts from one unscoped rollup: %s', async (order) => {
  localStorage.setItem('rice.scope', 'workspace/alpha');
  history.replaceState(null, '', '/#/frontier');
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: true, addEventListener() {}, removeEventListener() {} }));
  const reads: string[] = [];
  const treeReply = deferred();
  const statsReply = deferred();
  let changed = false;
  const native = item('issue/native', 'Issue', 'Remaining work');
  const workspace = item('workspace/alpha', 'Workspace', 'Alpha');
  const repository = item('repository/removed', 'Repository', 'Removed repository');
  const reply = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = pathOf(input); reads.push(path);
    const url = new URL(path, 'http://fixture.invalid');
    if (url.pathname === '/api/order') {
      const kind = url.searchParams.get('kind');
      if (kind === 'Workspace' || kind === 'Repository') {
        if (changed) await treeReply.promise;
        return reply({ ordered: kind === 'Workspace' ? [workspace] : changed ? [] : [repository], cyclic: [] });
      }
      return reply({ ordered: [], cyclic: [] });
    }
    if (url.pathname === '/api/stats') {
      if (changed && !url.searchParams.has('scope')) await statsReply.promise;
      return reply({ scope: url.searchParams.get('scope') ?? '', total: 7, frontierSize: 1, blocked: 0, openWork: [], byScope: [{ label: workspace.id, n: changed ? 7 : 3 }, { label: repository.id, n: 2 }], byKind: [], byStatus: [], errorBudgets: [] });
    }
    if (url.pathname === '/api/frontier') return reply({ items: [native] });
    if (url.pathname.startsWith('/api/context/')) return reply({ item: native, blockers: [], related: [], links: [], steps: [], gather: [] });
    if (url.pathname === '/api/fleet') return reply({ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } });
    if (url.pathname === '/api/config') return reply({ mode: 'solo', sources: [] });
    if (url.pathname === '/api/events') return reply({ events: [] });
    return reply({ items: [] });
  }));
  let receive: ((event: { data: string }) => void) | null = null;
  vi.stubGlobal('EventSource', class { onopen = null; onerror = null; close() {} set onmessage(handler: typeof receive) { receive = handler; } });
  const mounted = render(<App />);
  try {
    const tree = await screen.findByRole('tree', { name: 'Workspace and repository' });
    await within(tree).findByText('Removed repository');
    await waitFor(() => expect(within(tree).getByRole('treeitem', { name: /Alpha/ })).toHaveTextContent('3'));
    await act(async () => { await new Promise((done) => setTimeout(done, 350)); });
    const before = reads.filter((path) => path === '/api/stats').length;
    changed = true;
    act(() => receive?.({ data: JSON.stringify({ schemaVersion: 1, cursor: 1, id: 1, kind: 'reset', ts: '2026-10-03T09:00:00Z', summary: '' }) }));
    await waitFor(() => expect(reads.filter((path) => path === '/api/stats')).toHaveLength(before + 1));
    if (order === 'tree-before-stats') {
      await act(async () => treeReply.resolve());
      await waitFor(() => expect(within(tree).queryByText('Removed repository')).toBeNull());
      await act(async () => statsReply.resolve());
    } else {
      await act(async () => statsReply.resolve());
      await waitFor(() => expect(within(tree).getByRole('treeitem', { name: /Alpha/ })).toHaveTextContent('7'));
      await act(async () => treeReply.resolve());
    }
    await waitFor(() => expect(within(tree).queryByText('Removed repository')).toBeNull());
    await waitFor(() => expect(within(tree).getByRole('treeitem', { name: /Alpha/ })).toHaveTextContent('7'));
    await act(async () => { await new Promise((done) => setTimeout(done, 350)); });
    expect(reads.filter((path) => path === '/api/stats')).toHaveLength(before + 1);
    expect(location.hash).toBe('#/frontier');
  } finally {
    treeReply.resolve(); statsReply.resolve(); mounted.unmount();
  }
});
