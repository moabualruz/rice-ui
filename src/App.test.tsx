import { act, render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import App, { crumbsOf, openWorkOf, scopeTree } from './App';
import type { Item, SavedView } from './lib/api';
import { pathOf } from './test/fetch';

// nav finds a rail entry (a link) by its label; entries with a count read "<label> <n>".
const nav = (label: string) => screen.getByRole('link', { name: new RegExp(`^${label}( \\d+)?$`) });
const tree = () => screen.getByRole('tree', { name: 'Workspace and repository' });
const treeitem = (name: string) => within(tree()).findByRole('treeitem', { name: new RegExp(`^${name}\\b`) });
const drawer = () => screen.getByRole('complementary', { name: 'Context packet' });
const crumbs = () => screen.getByRole('navigation', { name: 'Active scope' });

// Most tests start where a returning user who chose All workspaces does; the first-visit default has its own test.
beforeEach(() => localStorage.setItem('rice.scope', ''));

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState(null, '', '/');
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.mode;
});

// wide stubs matchMedia so the drawer is a standing column (1440px and wider).
const wide = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {} }));

// An empty fleet in the served shape, for stubs that do not exercise the strip.
const emptyFleet = () => new Response(JSON.stringify({ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } }));

test.each([
  ['managed capacity fleet invalidation', 'fleet', false],
  ['generic sync without field coverage', 'sync', true],
] as const)('capacity publication preserves navigation bounds: %s', async (_name, kind, reconcileNavigation) => {
  history.replaceState(null, '', '#/Runner');
  const urls = recordingApi();
  const baseFetch = fetch;
  const runner = { id: 'agent:runner', kind: 'Runner', title: 'Managed runner', status: 'idle', blockedBy: 0, unblocks: 0 };
  const machine = { id: 'agent:host', kind: 'Machine', title: 'Managed host', status: 'up', blockedBy: 0, unblocks: 0 };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = pathOf(input);
    if (url === '/api/fleet') {
      urls.push(url);
      return new Response(JSON.stringify({ machines: [{ machine, runners: [runner], runnerState: { [runner.id]: { unit: 'runner.service', lastSeen: new Date().toISOString(), labels: [], job: null, disk: null } }, queued: {}, capabilities: [], health: {}, healthy: true }], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } }));
    }
    return baseFetch(input);
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  render(<App />);
  await within(await screen.findByRole('table', { name: 'Runners' })).findByText('Managed runner');
  await treeitem('Workspace one');
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  const reads = (path: string) => urls.filter((url) => url === path).length;
  const navigation = ['/api/order?kind=Workspace', '/api/order?kind=Repository', '/api/order?kind=View', '/api/config', '/api/whoami'];
  const before = navigation.map(reads);
  const fleetBefore = reads('/api/fleet');
  runner.status = 'busy';
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-10-05T00:00:00Z', kind, summary: 'runner report',
    nodes: [runner.id], nodeCount: 1,
  }) }));
  await waitFor(() => expect(within(screen.getByRole('table', { name: 'Runners' })).getByText('Busy')).toBeInTheDocument());
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(reads('/api/fleet')).toBe(fleetBefore + 1);
  expect(navigation.map(reads)).toEqual(before.map((count) => count + (reconcileNavigation ? 1 : 0)));
  expect(location.hash).toBe('#/Runner');
});

// Stub fetch so the list ops return a labelled item per endpoint, and config returns settings.
function stubApi() {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = pathOf(input);
      urls.push(url);
      if (url === '/api/fleet') return emptyFleet();
      if (url === '/api/status/public') return new Response(JSON.stringify({ services: [{ title: 'Public API', status: 'operational' }], incidents: [] }));
      // No embedding backend: the packet's Similar section says similarity is off.
      if (url.startsWith('/api/similar')) return new Response('off', { status: 503 });
      if (url.startsWith('/api/config')) return new Response(JSON.stringify({ mode: 'solo', isolation: 'shared', addr: ':8799', storePath: 'x.db', sources: [] }));
      // The first row of each list starts selected, so its packet (or release plan) is fetched too.
      const it = (id: string, kind = 'Issue') => ({ id, kind, title: `${id} packet`, status: 'open', blockedBy: 0, unblocks: 0 });
      if (url.startsWith('/api/context/')) return new Response(JSON.stringify({ item: it(decodeURIComponent(url.slice(13))), blockers: [], related: [], links: [] }));
      if (url.startsWith('/api/release/'))
        return new Response(JSON.stringify({ release: it(decodeURIComponent(url.slice(13)), 'Release'), status: 'active', total: 0, done: 0, open: 0, shippable: false, remaining: [], contents: [], notes: [] }));
      const op = url.replace('/api/', '');
      return new Response(JSON.stringify({ items: [{ id: op, kind: 'Issue', title: `${op} item`, status: 'open', blockedBy: 0, unblocks: 0 }] }));
    }),
  );
  return urls;
}

// A fetch stub that records every URL and answers order-by-kind with one row per kind (so the tree has
// "Workspace one" with "Repository one" under it), stats per scope, graph, release, context and search.
function recordingApi(stale: string[] = [], adapters: Item[] = []) {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = pathOf(input);
      urls.push(url);
      if (url === '/api/fleet') return emptyFleet();
      if (url.startsWith('/api/stats')) {
        const scoped = url.includes('scope=');
        const openWork = scoped ? [{ label: 'Issue', n: 3 }] : [{ label: 'Issue', n: 5 }, { label: 'PullRequest', n: 1 }];
        // The unscoped rollup carries every scope's open work (byScope): the tree's counts.
        const byScope = scoped ? [] : [{ label: 'repository/1', n: 2 }, { label: 'workspace/1', n: 3 }];
        return new Response(JSON.stringify({ scope: '', total: 9, frontierSize: scoped ? 1 : 2, blocked: 0, openWork, byScope, byKind: [{ label: 'Issue', n: scoped ? 3 : 5 }], byStatus: [], staleSources: stale }));
      }
      if (url === '/api/frontier?scope=workspace%2F1') {
        const row = (id: string, title: string, repository?: string) => ({ id, kind: 'Issue', title, status: 'open', blockedBy: 0, unblocks: 0, repository });
        return new Response(JSON.stringify({ items: [row('i/2', 'loose plan'), row('i/1', 'repo work', 'Repository one')] }));
      }
      if (url.startsWith('/api/order')) {
        const k = new URLSearchParams(url.split('?')[1]).get('kind') ?? '';
        const row = { id: `${k.toLowerCase()}/1`, kind: k, title: `${k} one`, status: 'open', blockedBy: 0, unblocks: 0 };
        return new Response(JSON.stringify({ ordered: [row], cyclic: [] }));
      }
      if (url.startsWith('/api/graph')) {
        const id = new URLSearchParams(url.split('?')[1]).get('id') ?? '';
        return new Response(JSON.stringify({ root: id, depth: 2, nodes: [{ id, kind: 'Issue', title: 'graph root', status: 'open', blockedBy: 0, unblocks: 0 }], edges: [] }));
      }
      if (url.startsWith('/api/release/')) {
        const id = decodeURIComponent(url.slice('/api/release/'.length));
        const release = { id, kind: 'Release', title: 'release plan title', status: 'active', blockedBy: 0, unblocks: 0 };
        return new Response(JSON.stringify({ release, status: 'active', total: 0, done: 0, open: 0, shippable: false, remaining: [], contents: [], notes: [] }));
      }
      if (url.startsWith('/api/context/')) {
        const id = decodeURIComponent(url.slice('/api/context/'.length));
        return new Response(JSON.stringify({ item: { id, kind: 'Issue', title: `ctx ${id}`, status: 'open', blockedBy: 0, unblocks: 0 }, blockers: [], related: [], links: [] }));
      }
      if (url.startsWith('/api/search')) return new Response(JSON.stringify({ items: [{ id: 'issue/9', kind: 'Issue', title: 'found item', status: 'open', blockedBy: 0, unblocks: 0 }] }));
      if (url.startsWith('/api/adapters')) return new Response(JSON.stringify({ items: adapters }));
      return new Response(JSON.stringify({ items: [] }));
    }),
  );
  return urls;
}

test('shows the frontier by default and switches screens via the rail, keeping the view in the URL', async () => {
  stubApi();
  render(<App />);
  await screen.findByText('frontier item');
  expect(screen.getByRole('heading', { level: 1, name: 'Ready frontier' })).toBeInTheDocument();
  fireEvent.click(nav('Incidents'));
  await screen.findByText('incidents item');
  expect(location.hash).toBe('#/incidents');
  expect(nav('Incidents')).toHaveAttribute('aria-current', 'page');
  fireEvent.click(nav('Config'));
  await screen.findByDisplayValue('solo');
});

test('the public status route does not load authenticated console data', async () => {
  history.replaceState(null, '', '/status');
  const urls = stubApi();
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Service status' });
  expect(screen.getByText('Public API')).toBeInTheDocument();
  expect(urls).toEqual(['/api/status/public']);
});

test('a linked view opens from the URL, and Back returns to the previous view', async () => {
  history.replaceState(null, '', '#/failures');
  const urls = stubApi();
  render(<App />);
  await screen.findByText('failures item');
  expect(urls).toContain('/api/failures');
  fireEvent.click(nav('Releases'));
  await screen.findByText('releases item');
  act(() => {
    history.replaceState(null, '', '#/adapters');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await screen.findByText('adapters item');
  // Going where the URL already points adds no history entry.
  fireEvent.click(nav('Adapters'));
  expect(location.hash).toBe('#/adapters');
});

test('catalog adapter rows show their served manifest without requesting a node packet', async () => {
  history.replaceState(null, '', '#/adapters');
  const urls = recordingApi([], [
    {
      id: 'adapter-kind:argocd',
      kind: 'Adapter',
      title: 'Argo CD',
      status: 'available',
      blockedBy: 0,
      unblocks: 0,
      manifest: { kind: 'argocd', version: '1.2.3', capabilities: ['deployments'], configSchema: { type: 'object', properties: { server: { type: 'string' } } } },
    },
  ]);
  render(<App />);

  const panel = await screen.findByRole('region', { name: 'Adapter manifest' });
  expect(panel).toHaveTextContent('Argo CD');
  expect(panel).toHaveTextContent('argocd');
  expect(panel).toHaveTextContent('1.2.3');
  expect(panel).toHaveTextContent('deployments');
  expect(within(panel).getByRole('heading', { name: 'Configuration schema' })).toBeInTheDocument();
  expect(panel).toHaveTextContent('"server"');
  expect(urls.some((url) => url.startsWith('/api/context/'))).toBe(false);
});

test('registered Tier 3 adapter rows open their node packet', async () => {
  history.replaceState(null, '', '#/adapters');
  const urls = recordingApi([], [
    {
      id: 'adapter:jira-sidecar',
      kind: 'Adapter',
      title: 'Jira sidecar',
      status: 'active',
      blockedBy: 0,
      unblocks: 0,
      manifest: { kind: 'external', version: '2.3.0', capabilities: ['issues'], configSchema: { type: 'object' } },
    },
  ]);
  render(<App />);

  expect(await within(drawer()).findByRole('heading', { name: 'ctx adapter:jira-sidecar' })).toBeInTheDocument();
  expect(urls).toContain('/api/context/adapter%3Ajira-sidecar');
  expect(screen.queryByRole('region', { name: 'Adapter manifest' })).toBeNull();
});

test('the terminal theme adds its status line with the scope counts and mode; other themes do not', async () => {
  recordingApi();
  const { unmount } = render(<App />);
  await screen.findByRole('treeitem', { name: /Workspace one/ });
  expect(screen.queryByRole('status', { name: 'Status line' })).toBeNull();
  unmount();
  localStorage.setItem('rice.theme', 'terminal');
  recordingApi();
  render(<App />);
  const bar = await screen.findByRole('status', { name: 'Status line' });
  await waitFor(() => expect(bar).toHaveTextContent('NORMALfrontier 2 ready · 0 blocked'));
  fireEvent.keyDown(window, { key: '/' });
  await waitFor(() => expect(bar).toHaveTextContent('SEARCH'));
  localStorage.removeItem('rice.theme');
});

test('the shell has the unified regions and nav groups', async () => {
  recordingApi();
  render(<App />);
  expect(crumbs()).toHaveTextContent('All workspaces');
  for (const g of ['Views', 'Entities', 'Signals', 'Fleet', 'System']) expect(screen.getByRole('group', { name: g })).toBeInTheDocument();
  expect(screen.getByRole('main')).toBeInTheDocument();
  expect(drawer()).toHaveTextContent('No item selected');
  expect(screen.getByRole('contentinfo', { name: 'Fleet' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'rice-observe' })).toHaveAttribute('href', '#/frontier');
});

test('a stale forge sync warns above every view and links to its health in Config', async () => {
  recordingApi(['github']);
  render(<App />);
  const banner = await screen.findByText(/Sync is stale for github/);
  expect(banner).toHaveTextContent('may be out of date');
  expect(screen.getByRole('link', { name: 'See its sync health in Config' })).toHaveAttribute('href', '#/config');
});

// A fleet of 294 sources can all age out at once (a forge outage): the banner names the first few and
// counts the rest, instead of 300 names pushing every view below the fold (ticket 68).
test('a stale banner over many sources names three and counts the rest', async () => {
  recordingApi(Array.from({ length: 300 }, (_, i) => `github:org/r${i}`));
  render(<App />);
  const banner = await screen.findByText(/Sync is stale for github:org\/r0, github:org\/r1, github:org\/r2 and 297 more:/);
  expect(banner).not.toHaveTextContent('github:org/r3,');
  expect(screen.getByRole('link', { name: 'See its sync health in Config' })).toHaveAttribute('href', '#/config');
});

test('a stale banner preserves supplied stale order and appends only due Sources without duplicates', async () => {
  const first = 'github:org/z', second = 'github:org/a', due = 'github:org/due', fresh = 'github:org/fresh';
  recordingApi([first, second, first]);
  const baseFetch = fetch;
  const now = Date.now();
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const response = await baseFetch(input);
    if (!pathOf(input).startsWith('/api/stats')) return response;
    return new Response(JSON.stringify({ ...await response.json(), sourceExpiries: [
      { name: first, freshUntil: new Date(now - 1).toISOString() },
      { name: due, freshUntil: new Date(now - 1).toISOString() },
      { name: fresh, freshUntil: new Date(now + 60_000).toISOString() },
    ] }));
  }));
  render(<App />);
  const banner = await screen.findByText(/Sync is stale for github:org\/z, github:org\/a, github:org\/due:/);
  expect(banner).not.toHaveTextContent('more');
  expect(banner).not.toHaveTextContent(fresh);
});

test('a first visit opens on the first Workspace; All workspaces stays chosen once picked', async () => {
  localStorage.removeItem('rice.scope');
  const urls = recordingApi();
  const { unmount } = render(<App />);
  await waitFor(() => expect(crumbs()).toHaveTextContent('Workspace one'));
  await waitFor(() => expect(urls).toContain('/api/frontier?scope=workspace%2F1'));
  unmount();
  localStorage.setItem('rice.scope', '');
  recordingApi();
  render(<App />);
  await screen.findByRole('treeitem', { name: /Workspace one/ });
  expect(crumbs()).toHaveTextContent('All workspaces');
  expect(crumbs()).not.toHaveTextContent('Workspace one');
});

test('the scope tree nests each Repository under its Workspace and is keyboard operable', async () => {
  const urls = recordingApi();
  render(<App />);
  const repo = await treeitem('Repository one');
  expect(repo).toHaveAttribute('aria-level', '3');
  const ws = await treeitem('Workspace one');
  expect(ws).toHaveAttribute('aria-level', '2');
  expect(ws).toHaveAttribute('aria-expanded', 'true');
  expect(urls).toContain('/api/order?kind=Repository&scope=workspace%2F1');

  const all = await treeitem('All workspaces');
  expect(all).toHaveAttribute('aria-selected', 'true');
  all.focus();
  fireEvent.keyDown(tree(), { key: 'ArrowDown' });
  expect(ws).toHaveFocus();
  fireEvent.keyDown(tree(), { key: 'ArrowDown' });
  expect(repo).toHaveFocus();
  fireEvent.keyDown(tree(), { key: 'Enter' });
  await waitFor(() => expect(repo).toHaveAttribute('aria-selected', 'true'));
  expect(within(crumbs()).getAllByRole('button').map((b) => b.textContent)).toEqual(['All workspaces', 'Workspace one', 'Repository one']);

  fireEvent.keyDown(tree(), { key: 'Home' });
  expect(all).toHaveFocus();
  fireEvent.keyDown(tree(), { key: 'ArrowUp' }); // already first: focus stays
  expect(all).toHaveFocus();
  fireEvent.keyDown(tree(), { key: 'End' });
  expect(repo).toHaveFocus();
  // Left closes a Workspace, Right opens it; only a Workspace takes them.
  ws.focus();
  fireEvent.keyDown(tree(), { key: 'ArrowLeft' });
  await waitFor(() => expect(ws).toHaveAttribute('aria-expanded', 'false'));
  expect(within(tree()).queryByRole('treeitem', { name: /^Repository one/ })).toBeNull();
  fireEvent.keyDown(tree(), { key: 'ArrowRight' });
  await treeitem('Repository one');
  all.focus();
  expect(fireEvent.keyDown(tree(), { key: 'ArrowRight' })).toBe(true);
  // Keys the tree does not own pass through, so Tab still leaves it.
  expect(fireEvent.keyDown(tree(), { key: 'Tab' })).toBe(true);
});

test('a twisty collapses a Workspace and the choice survives a reload', async () => {
  recordingApi();
  const { unmount } = render(<App />);
  await treeitem('Repository one');
  fireEvent.click(screen.getByRole('button', { name: 'Collapse Workspace one' }));
  await waitFor(() => expect(within(tree()).queryByRole('treeitem', { name: /^Repository one/ })).toBeNull());
  expect(JSON.parse(localStorage.getItem('rice.open')!)).toEqual([]);
  unmount();
  render(<App />);
  await screen.findByRole('button', { name: 'Expand Workspace one' });
  expect(within(tree()).queryByRole('treeitem', { name: /^Repository one/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Expand Workspace one' }));
  await treeitem('Repository one');
});

test('a corrupt stored expansion is ignored: every Workspace starts open', async () => {
  localStorage.setItem('rice.open', '{nope');
  recordingApi();
  render(<App />);
  await treeitem('Repository one');
});

test('with a saved scope no longer in the tree, the tree is still reachable by Tab', async () => {
  localStorage.setItem('rice.scope', 'workspace/gone');
  recordingApi();
  render(<App />);
  await treeitem('Repository one');
  expect(await treeitem('All workspaces')).toHaveAttribute('tabindex', '0');
  expect(crumbs()).toHaveTextContent('All workspaces');
});

test('rail entries and tree rows show their counts for the scope; a crumb re-scopes', async () => {
  const urls = recordingApi();
  render(<App />);
  await waitFor(() => expect(nav('Issues')).toHaveTextContent('5'));
  expect(nav('Issues')).toHaveAttribute('data-kind', 'Issue');
  expect(nav('Ready frontier')).toHaveTextContent('2');
  await waitFor(() => expect(within(tree()).getByRole('treeitem', { name: /^All workspaces/ })).toHaveTextContent('ALL6'));
  expect(await treeitem('Workspace one')).toHaveTextContent('WS3');
  fireEvent.click(await treeitem('Workspace one'));
  await waitFor(() => expect(nav('Issues')).toHaveTextContent('3'));
  expect(urls).toContain('/api/stats?scope=workspace%2F1');
  fireEvent.click(within(crumbs()).getByRole('button', { name: 'All workspaces' }));
  await waitFor(() => expect(nav('Issues')).toHaveTextContent('5'));
  expect(localStorage.getItem('rice.scope')).toBe('');
});

// One stats call counts every tree row (byScope). A request per row flooded the browser's connections
// on the live store (298 rows, again on every change event) and the drawer's packet waited behind them
// for seconds (e747657, feature/search: Enter showed no packet in time).
test('the tree reads every row count from one stats call, not one per row', async () => {
  const urls = recordingApi();
  render(<App />);
  await waitFor(async () => expect(await treeitem('Repository one')).toHaveTextContent(/2$/));
  expect(await treeitem('Workspace one')).toHaveTextContent('WS3');
  expect(urls.filter((u) => u.startsWith('/api/stats?scope=repository'))).toEqual([]);
});

test('failed tree counts leave the rows without numbers', async () => {
  recordingApi();
  const ok = fetch;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => (pathOf(input) === '/api/stats' ? new Response('down', { status: 500 }) : ok(input))));
  render(<App />);
  const ws = await treeitem('Workspace one');
  await waitFor(() => expect(ws).toHaveTextContent(/^Workspace oneWS$/));
});

test('at workspace scope the frontier is grouped by Repository', async () => {
  recordingApi();
  render(<App />);
  fireEvent.click(await treeitem('Workspace one'));
  const table = await screen.findByRole('table');
  await within(table).findByText('repo work');
  expect(within(table).getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['Repository one1 ready · 1 total', 'No Repository1 ready · 1 total']);
});

test('below the rail breakpoint a menu button opens the rail with a scrim, and choosing an entry closes it', async () => {
  recordingApi();
  render(<App />);
  const menu = screen.getByRole('button', { name: 'Open navigation' });
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(menu);
  expect(menu).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(nav('Order'));
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(menu);
  fireEvent.click(screen.getByRole('button', { name: 'Close navigation' }));
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(menu);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(menu).toHaveAttribute('aria-expanded', 'false');
});

test('an entity entry lists that kind, filtered to the chosen scope', async () => {
  const urls = recordingApi();
  render(<App />);
  fireEvent.click(await treeitem('Workspace one'));
  fireEvent.click(nav('Issues'));
  await screen.findByText('Issue one');
  expect(urls).toContain('/api/order?kind=Issue&scope=workspace%2F1');
  expect(localStorage.getItem('rice.scope')).toBe('workspace/1'); // the scope survives reloads
});

test('selecting a row slides the packet in; its close button, the scrim and Esc slide it out', async () => {
  recordingApi();
  render(<App />);
  expect(drawer()).toHaveAttribute('inert');
  fireEvent.click(nav('Issues'));
  fireEvent.click(await within(screen.getByRole('main')).findByText('Issue one'));
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx issue/1'));
  expect(drawer()).not.toHaveAttribute('inert');
  expect(within(screen.getByRole('main')).getByText('Issue one')).toBeInTheDocument(); // the list stays in the main view
  fireEvent.click(within(drawer()).getByRole('button', { name: 'Close packet' }));
  expect(drawer()).toHaveAttribute('inert');
  fireEvent.click(within(screen.getByRole('main')).getByText('Issue one'));
  fireEvent.click(screen.getByRole('button', { name: 'Close packet overlay' }));
  expect(drawer()).toHaveAttribute('inert');
  fireEvent.click(within(screen.getByRole('main')).getByText('Issue one'));
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(drawer()).toHaveAttribute('inert');
});

test('at 1440px and wider the drawer is a standing column showing the first row', async () => {
  wide();
  const urls = recordingApi();
  render(<App />);
  fireEvent.click(nav('Issues'));
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx issue/1'));
  expect(drawer()).not.toHaveAttribute('inert');
  expect(urls).toContain('/api/context/issue%2F1');
});

test('a related item in the packet opens in the drawer', async () => {
  recordingApi();
  const ok = fetch;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      if (pathOf(input) !== '/api/context/issue%2F1') return ok(input);
      const item = { id: 'issue/1', kind: 'Issue', title: 'first', status: 'open', blockedBy: 0, unblocks: 0 };
      const next = { id: 'adr/7', kind: 'ADR', title: 'the decision', status: 'open', blockedBy: 0, unblocks: 0 };
      return new Response(JSON.stringify({ item, blockers: [], related: [{ rel: 'decides', dir: 'in', item: next }], links: [] }));
    }),
  );
  render(<App />);
  fireEvent.click(nav('Issues'));
  fireEvent.click(await screen.findByText('Issue one'));
  fireEvent.click(await within(drawer()).findByRole('button', { name: /decides/ }));
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx adr/7'));
});

test('opening another item starts the drawer clean: no draft carries over from the previous one', async () => {
  recordingApi();
  const recordedFetch = fetch;
  let holdOrder = false;
  let releaseOrder!: () => void;
  const heldOrder = new Promise<void>((resolve) => { releaseOrder = resolve; });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    if (holdOrder && pathOf(input).startsWith('/api/order?kind=PullRequest')) await heldOrder;
    return recordedFetch(input);
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  render(<App />);
  fireEvent.click(nav('Order'));
  fireEvent.click(await screen.findByText('Issue one'));
  await within(drawer()).findByText('Next steps');
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'done' } });
  fireEvent.change(screen.getByLabelText('Assignee'), { target: { value: 'ana' } });

  fireEvent.click(within(screen.getByRole('group', { name: 'Kind' })).getByRole('button', { name: 'PullRequest' }));
  const oldTitle = await screen.findByText('PullRequest one');
  holdOrder = true;
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '', kind: 'sync', summary: 'order changed', nodes: ['pullrequest/1'],
  }) }));
  await waitFor(() => expect(oldTitle.isConnected).toBe(false));
  await act(async () => { releaseOrder(); });
  await screen.findByText('PullRequest one');
  fireEvent.click(within(screen.getByRole('table', { name: 'Ordered' })).getByRole('row', { name: /PullRequest one/ }));
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx pullrequest/1'));
  expect(screen.getByLabelText('Status')).toHaveValue('open');
  expect(screen.getByLabelText('Assignee')).toHaveValue('');
});

test('opening Graph with an item selected centers the graph on it', async () => {
  const urls = recordingApi();
  render(<App />);
  fireEvent.click(nav('Issues'));
  fireEvent.click(await screen.findByText('Issue one'));
  fireEvent.click(nav('Graph'));
  await waitFor(() => expect(urls).toContain('/api/graph?id=issue%2F1&depth=2'));
});

// With nothing selected at All workspaces the graph draws the most connected nodes, never a first
// Workspace's neighbourhood; with a scope it centres on the scope (ticket 68, J4).
test('opening Graph with nothing selected draws the scope, or at All workspaces the most connected nodes', async () => {
  const urls = recordingApi();
  const { unmount } = render(<App />);
  fireEvent.click(nav('Graph'));
  await waitFor(() => expect(urls).toContain('/api/graph?limit=50'));
  expect(urls.some((u) => u.startsWith('/api/graph?id='))).toBe(false);
  unmount();
  localStorage.setItem('rice.scope', 'workspace/1');
  render(<App />);
  fireEvent.click(nav('Graph'));
  await waitFor(() => expect(urls).toContain('/api/graph?id=workspace%2F1&depth=2'));
});

test('graph changes refresh derived fleet aggregates without rereading unrelated shared data', async () => {
  const urls = recordingApi();
  const baseFetch = fetch;
  let frontierReads = 0;
  let frontierTitle = 'frontier 1';
  let fleetReads = 0;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const response = await baseFetch(input);
    if (pathOf(input) === '/api/fleet') {
      fleetReads++;
      const body = await response.json();
      return new Response(JSON.stringify({ ...body, pipelines: { running: fleetReads, passed: 0, failed: 0 } }));
    }
    if (pathOf(input) !== '/api/frontier') return response;
    const body = await response.json();
    frontierReads++;
    return new Response(JSON.stringify({ ...body, items: [{ id: 'issue/1', kind: 'Issue', title: frontierTitle, status: 'open', blockedBy: 0, unblocks: 0 }] }));
  }));
  let source: { onmessage: ((e: unknown) => void) | null } | undefined;
  vi.stubGlobal(
    'EventSource',
    class {
      onmessage: ((e: unknown) => void) | null = null;
      constructor(public url: string) {
        urls.push(`sse:${url}`);
        source = this;
      }
      close() {}
    },
  );
  render(<App />);
  expect(await screen.findByText('frontier 1')).toBeInTheDocument();
  const pipelineCard = () => within(screen.getByRole('region', { name: 'Pipelines' }));
  await waitFor(() => expect(pipelineCard().getByText('1')).toBeInTheDocument());
  expect(urls).toContain('sse:/api/watch');
  const count = (path: string) => urls.filter((url) => url === path).length;
  const countTree = () => urls.filter((url) => url.startsWith('/api/order?kind=Workspace') || url.startsWith('/api/order?kind=Repository')).length;
  await waitFor(() => {
    // All workspaces mounts the shell rollup and the dashboard stats projector once each.
    expect(count('/api/stats')).toBe(2);
    expect(count('/api/whoami')).toBe(1);
    expect(count('/api/fleet')).toBe(1);
    expect(count('/api/config')).toBe(1);
    expect(countTree()).toBe(3);
  });
  const before = { stats: count('/api/stats'), whoami: count('/api/whoami'), fleet: count('/api/fleet'), config: count('/api/config'), frontier: count('/api/frontier'), boards: count('/api/order?kind=View'), tree: countTree() };
  frontierTitle = 'frontier title refetched';
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-26T10:00:00Z', kind: 'title_update', summary: 'title changed',
    nodeCount: 1, nodes: ['issue/1'],
  }) }));
  expect(await screen.findByText('frontier title refetched')).toBeInTheDocument();
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(count('/api/frontier')).toBe(before.frontier + 1);
  expect(count('/api/stats')).toBe(before.stats);
  expect(count('/api/order?kind=View')).toBe(before.boards);
  expect(count('/api/whoami')).toBe(before.whoami);
  expect(count('/api/fleet')).toBe(before.fleet);
  expect(count('/api/config')).toBe(before.config);
  expect(countTree()).toBe(before.tree);

  frontierTitle = 'frontier 2';
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 2, id: 2, ts: '2026-09-26T10:00:01Z', kind: 'set-status', summary: 'status changed',
  }) }));
  expect(await screen.findByText('frontier 2')).toBeInTheDocument();
  await waitFor(() => expect(urls.filter((u) => u === '/api/frontier')).toHaveLength(before.frontier + 2));
  await waitFor(() => expect(count('/api/stats')).toBe(before.stats + 2));
  await waitFor(() => expect(count('/api/fleet')).toBe(before.fleet + 1));
  await waitFor(() => expect(pipelineCard().getByText('2')).toBeInTheDocument());
  expect(count('/api/whoami')).toBe(before.whoami);
  expect(count('/api/config')).toBe(before.config);
  const afterStatus = {
    stats: count('/api/stats'), whoami: count('/api/whoami'), fleet: count('/api/fleet'),
    config: count('/api/config'), boards: count('/api/order?kind=View'), tree: countTree(),
  };

  fireEvent.click(screen.getByText('frontier 2'));
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx issue/1'));
  const packetReads = count('/api/context/issue%2F1');
  frontierTitle = 'frontier 3';
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 3, id: 3, ts: '2026-09-26T10:00:02Z', kind: 'future_graph_change', summary: 'new event kind',
    nodeCount: 1, nodes: ['issue/1'],
  }) }));
  expect(await screen.findByText('frontier 3')).toBeInTheDocument();
  await waitFor(() => expect(urls.filter((u) => u === '/api/frontier')).toHaveLength(before.frontier + 3));
  await waitFor(() => expect(count('/api/context/issue%2F1')).toBe(packetReads + 1));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(count('/api/stats')).toBe(afterStatus.stats);
  expect(count('/api/fleet')).toBe(afterStatus.fleet);
  expect(count('/api/whoami')).toBe(afterStatus.whoami);
  expect(count('/api/config')).toBe(afterStatus.config);
  expect(count('/api/order?kind=View')).toBe(afterStatus.boards);
  expect(countTree()).toBe(afterStatus.tree);

  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 4, id: 4, ts: '2026-09-26T10:00:03Z', kind: 'view', summary: 'saved view added',
  }) }));
  await waitFor(() => expect(count('/api/config')).toBe(afterStatus.config + 1));
  expect(count('/api/fleet')).toBe(afterStatus.fleet);
  expect(count('/api/whoami')).toBe(afterStatus.whoami);
});

test('caller identity refreshes when a pushed graph change touches the caller', async () => {
  const urls = recordingApi();
  const recordedFetch = fetch;
  let callerTitle = 'Caller One';
  let membershipTitle = 'Workspace one';
  let membershipRole = 'owner';
  let membershipVisible = true;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const response = await recordedFetch(input);
    if (pathOf(input) === '/api/whoami') {
      return new Response(JSON.stringify({ person: 'person/mkh', title: callerTitle, authenticated: true, via: 'owner', mode: 'solo', memberships: membershipVisible ? [{ scope: 'workspace/1', kind: 'Workspace', title: membershipTitle, role: membershipRole }] : [] }));
    }
    return response;
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  render(<App />);
  expect(await screen.findByRole('button', { name: 'Signed in as Caller One' })).toBeInTheDocument();
  fireEvent.click(nav('Access'));
  expect(await screen.findByText('Workspace one · owner')).toBeInTheDocument();
  const countWhoami = () => urls.filter((url) => url === '/api/whoami').length;
  callerTitle = 'Caller Two';
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T00:00:00Z', kind: 'title_update', summary: 'caller title changed',
    nodeCount: 1, nodes: ['person/mkh'],
  }) }));
  expect(await screen.findByRole('button', { name: 'Signed in as Caller Two' })).toBeInTheDocument();
  await waitFor(() => expect(countWhoami()).toBe(2));
  membershipTitle = 'Workspace renamed';
  membershipRole = 'member';
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 2, id: 2, ts: '2026-09-27T00:00:01Z', kind: 'add-edge', summary: 'caller membership changed',
    nodeCount: 2, nodes: ['person/mkh', 'workspace/1'],
  }) }));
  expect(await screen.findByText('Workspace renamed · member')).toBeInTheDocument();
  await waitFor(() => expect(countWhoami()).toBe(3));

  callerTitle = 'Caller Three';
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 3, id: 3, ts: '2026-09-27T00:00:02Z', kind: 'release-claim', summary: 'claim expired',
    nodeCount: 2, nodes: ['issue/1', 'person/mkh'],
  }) }));
  expect(await screen.findByRole('button', { name: 'Signed in as Caller Three' })).toBeInTheDocument();
  await waitFor(() => expect(countWhoami()).toBe(4));

  membershipVisible = false;
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 4, id: 4, ts: '2026-09-27T00:00:03Z', kind: 'remove-edge', summary: 'membership changed',
  }) }));
  await waitFor(() => expect(countWhoami()).toBe(5));
  await waitFor(() => expect(screen.queryByText('Workspace renamed · member')).not.toBeInTheDocument());
});

test('caller identity refreshes when a graph event arrives during its first load', async () => {
  let whoamiCalls = 0;
  let releaseInitial: ((response: Response) => void) | undefined;
  const recordedFetch = fetch;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    if (pathOf(input) !== '/api/whoami') return recordedFetch(input);
    whoamiCalls++;
    if (whoamiCalls === 1) return await new Promise<Response>((resolve) => { releaseInitial = resolve; });
    return new Response(JSON.stringify({ person: 'person/mkh', title: 'Fresh caller', authenticated: true, via: 'owner', mode: 'solo', memberships: [] }));
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  render(<App />);
  await waitFor(() => expect(whoamiCalls).toBe(1));

  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T00:00:00Z', kind: 'title_update', summary: 'caller updated',
    nodeCount: 1, nodes: ['person/mkh'],
  }) }));
  expect(await screen.findByRole('button', { name: 'Signed in as Fresh caller' })).toBeInTheDocument();
  await waitFor(() => expect(whoamiCalls).toBe(2));

  await act(async () => releaseInitial!(new Response(JSON.stringify({ person: 'person/mkh', title: 'Stale caller', authenticated: true, via: 'owner', mode: 'solo', memberships: [] }))));
  expect(screen.getByRole('button', { name: 'Signed in as Fresh caller' })).toBeInTheDocument();
});

test('stats snapshots and machine health pushes do not reload the scope tree', async () => {
  const urls = recordingApi();
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  render(<App />);
  const treeReads = () => urls.filter((url) => url.startsWith('/api/order?kind=Workspace') || url.startsWith('/api/order?kind=Repository')).length;
  await waitFor(() => expect(treeReads()).toBe(3));
  const before = treeReads();
  const push = (message: object) => act(() => source!.onmessage!({ data: JSON.stringify(message) }));
  push({ schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T00:00:00Z', kind: 'stats_snapshot', summary: 'hourly sample' });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(treeReads()).toBe(before);
  fireEvent.keyDown(window, { key: 'Escape' });
  push({
    schemaVersion: 1, cursor: 2, id: 2, ts: '2026-09-27T00:00:01Z', kind: 'machine_health', summary: 'machine sample',
    nodeCount: 1, nodes: ['machine/1'], changes: { 'machine/1': { 'health.cpu': { old: 0.1, new: 0.2 } } },
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(treeReads()).toBe(before);
});

test('an open context refreshes derived lists after an unrelated graph mutation', async () => {
  const urls = stubApi();
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor(public url: string) {
      urls.push(`sse:${url}`);
      source = this;
    }
    close() {}
  });
  render(<App />);
  fireEvent.click(await screen.findByText('frontier item'));
  await waitFor(() => expect(urls.some((url) => url.startsWith('/api/context/'))).toBe(true));
  const contextReads = () => urls.filter((url) => url.startsWith('/api/context/')).length;
  const before = contextReads();

  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T00:00:00Z', kind: 'set-status', summary: 'another item changed',
    nodeCount: 1, nodes: ['person/new'],
  }) }));

  await waitFor(() => expect(contextReads()).toBe(before + 1));
});

test('an ADR decision log refreshes when an intermediate supersedes edge changes', async () => {
  wide();
  const urls: string[] = [];
  let chainUpdated = false;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = pathOf(input);
    urls.push(url);
    if (url === '/api/fleet') return emptyFleet();
    if (url.startsWith('/api/stats')) return new Response(JSON.stringify({ scope: '', total: 0, frontierSize: 0, blocked: 0, openWork: [], byScope: [], byKind: [], byStatus: [] }));
    if (url.startsWith('/api/order?kind=ADR')) return new Response(JSON.stringify({ ordered: [{ id: 'adr/0', kind: 'ADR', title: 'decision adr/0', status: 'resolved', blockedBy: 0, unblocks: 0 }], cyclic: [] }));
    if (url.startsWith('/api/context/')) {
      const id = decodeURIComponent(url.slice('/api/context/'.length));
      const item = { id, kind: 'ADR', title: `decision ${id}`, status: 'resolved', blockedBy: 0, unblocks: 0 };
      const related = id === 'adr/0'
        ? [{ rel: 'supersedes', dir: 'in', item: { id: 'adr/1', kind: 'ADR', title: 'decision adr/1', status: 'resolved', blockedBy: 0, unblocks: 0 } }]
        : id === 'adr/1'
          ? [
              ...(chainUpdated ? [{ rel: 'supersedes', dir: 'in', item: { id: 'adr/2', kind: 'ADR', title: 'decision adr/2', status: 'resolved', blockedBy: 0, unblocks: 0 } }] : []),
              { rel: 'supersedes', dir: 'out', item: { id: 'adr/0', kind: 'ADR', title: 'decision adr/0', status: 'resolved', blockedBy: 0, unblocks: 0 } },
            ]
          : [];
      return new Response(JSON.stringify({ item, blockers: [], related, links: [] }));
    }
    if (url.startsWith('/api/events')) return new Response(JSON.stringify({ events: [] }));
    return new Response(JSON.stringify({ items: [] }));
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });

  render(<App />);
  fireEvent.click(nav('ADRs'));
  fireEvent.click(await screen.findByText('decision adr/0'));
  const log = await within(drawer()).findByRole('region', { name: 'Decision log' });
  expect(within(log).getAllByRole('listitem')).toHaveLength(2);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(drawer()).not.toHaveAttribute('inert'); // the wide layout keeps its standing packet visible

  chainUpdated = true;
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T00:00:00Z', kind: 'add-edge', summary: 'intermediate ADR supersedes prior decision',
    nodeCount: 2, nodes: ['adr/2', 'adr/1'],
  }) }));

  await waitFor(() => expect(within(within(drawer()).getByRole('region', { name: 'Decision log' })).getByText(/decision adr\/2/)).toBeInTheDocument());
  expect(urls.filter((url) => url === '/api/context/adr%2F0')).toHaveLength(2);
});

test('complete graph field changes patch loaded boards while incomplete and structural events reconcile them', async () => {
  const urls = recordingApi();
  const baseFetch = fetch;
  let boardReads = 0;
  let newViewExists = false;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const response = await baseFetch(input);
    if (pathOf(input) !== '/api/order?kind=View') return response;
    const body = await response.json();
    boardReads++;
    return new Response(JSON.stringify({ ...body, ordered: [
      { id: 'view/1', kind: 'View', title: `View GET ${boardReads}`, status: 'open', blockedBy: 0, unblocks: 0 },
      ...(newViewExists ? [{ id: 'view/2', kind: 'View', title: 'New view', status: 'open', blockedBy: 0, unblocks: 0 }] : []),
    ] }));
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor(public url: string) {
      urls.push(`sse:${url}`);
      source = this;
    }
    close() {}
  });

  render(<App />);
  expect(await screen.findByRole('link', { name: 'View GET 1' })).toBeInTheDocument();
  const boardReadsNow = () => urls.filter((url) => url === '/api/order?kind=View').length;
  const event = (kind: string, cursor: number, extra: Record<string, unknown> = {}) => ({
    schemaVersion: 1, cursor, id: cursor, ts: `2026-09-26T10:00:0${cursor}Z`, kind, summary: kind, ...extra,
  });

  act(() => source!.onmessage!({ data: JSON.stringify(event('upsert-node', 1, {
    nodeCount: 1,
    nodes: ['view/1'],
    changes: { 'view/1': { title: { old: 'View GET 1', new: 'View pushed' }, status: { old: 'open', new: 'done' } } },
  })) }));
  expect(await screen.findByRole('link', { name: 'View pushed' })).toBeInTheDocument();
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(boardReadsNow()).toBe(1);

  act(() => source!.onmessage!({ data: JSON.stringify(event('upsert-node', 2, {
    nodeCount: 1,
    nodes: ['issue/1'],
    changes: { 'issue/1': { status: { old: 'open', new: 'in-progress' } } },
  })) }));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(boardReadsNow()).toBe(1);

  newViewExists = true;
  act(() => source!.onmessage!({ data: JSON.stringify(event('upsert-node', 3, {
    nodeCount: 1,
    nodes: ['view/2'],
    changes: { 'view/2': {
      id: { old: null, new: 'view/2' },
      kind: { old: null, new: 'View' },
      title: { old: null, new: 'New view' },
      status: { old: null, new: 'open' },
    } },
  })) }));
  await waitFor(() => expect(boardReadsNow()).toBe(2));
  expect(await screen.findByRole('link', { name: 'View GET 2' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'New view' })).toBeInTheDocument();

  act(() => source!.onmessage!({ data: JSON.stringify(event('set-status', 4, { nodeCount: 1, nodes: ['view/1'] })) }));
  await waitFor(() => expect(boardReadsNow()).toBe(3));
  expect(await screen.findByRole('link', { name: 'View GET 3' })).toBeInTheDocument();

  act(() => source!.onmessage!({ data: JSON.stringify(event('future_graph_change', 5, {
    nodeCount: 1, nodes: ['issue/other'], changes: { 'issue/other': { kind: { old: null, new: 'Issue' } } },
  })) }));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(boardReadsNow()).toBe(3);

  act(() => source!.onmessage!({ data: JSON.stringify(event('future_graph_change', 6, {
    nodeCount: 1, nodes: ['view/1'],
  })) }));
  await waitFor(() => expect(boardReadsNow()).toBe(4));

  act(() => source!.onmessage!({ data: JSON.stringify(event('add-edge', 7, {
    nodeCount: 2, nodes: ['view/1', 'project/1'],
  })) }));
  await waitFor(() => expect(boardReadsNow()).toBe(5));
  expect(await screen.findByRole('link', { name: 'View GET 5' })).toBeInTheDocument();
});

test('SLO budget events push loaded dashboard rows and reconcile only stats for an unknown target', async () => {
  history.replaceState(null, '', '#/dashboards');
  const urls = recordingApi();
  const baseFetch = fetch;
  let budgets = [{ slo: 'api-availability', target: 'release:api', remaining: 0.8, observedAt: '2026-09-26T10:00:00Z', sampleTimeStatus: 'valid' }];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const response = await baseFetch(input);
    if (!pathOf(input).startsWith('/api/stats')) return response;
    const body = await response.json();
    return new Response(JSON.stringify({ ...body, errorBudgets: budgets }));
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor(public url: string) {
      urls.push(`sse:${url}`);
      source = this;
    }
    close() {}
  });

  render(<App />);
  expect(await screen.findByText('80% left')).toBeInTheDocument();
  const count = (path: string) => urls.filter((url) => url === path).length;
  await waitFor(() => expect(count('/api/stats')).toBeGreaterThan(0));
  const before = { stats: count('/api/stats'), frontier: count('/api/frontier'), fleet: count('/api/fleet'), config: count('/api/config') };
  const event = (cursor: number, target: string, old: number | null, next: number | null) => ({
    schemaVersion: 1,
    cursor,
    id: cursor,
    ts: `2026-09-26T10:00:0${cursor}Z`,
    kind: 'slo_error_budget',
    summary: next === null ? 'SLO error budget cleared' : 'SLO error budget updated',
    nodeCount: 1,
    nodes: [target],
    changes: {
      [target]: {
        'health.errorBudget': { old, new: next },
        'healthObservedAt.errorBudget': { old: '2026-09-26T10:00:00Z', new: next === null ? null : `2026-09-26T10:00:0${cursor}Z` },
      },
    },
  });

  act(() => source!.onmessage!({ data: JSON.stringify(event(1, 'release:api', 0.8, 0.42)) }));
  expect(await screen.findByText('42% left')).toBeInTheDocument();
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(count('/api/stats')).toBe(before.stats);
  expect(count('/api/frontier')).toBe(before.frontier);
  expect(count('/api/fleet')).toBe(before.fleet);
  expect(count('/api/config')).toBe(before.config);

  budgets = [
    { slo: 'api-availability', target: 'release:api', remaining: 0.42, observedAt: '2026-09-26T10:01:00Z', sampleTimeStatus: 'valid' },
    { slo: 'worker-latency', target: 'release:worker', remaining: 0.9, observedAt: '2026-09-26T10:00:00Z', sampleTimeStatus: 'valid' },
  ];
  act(() => source!.onmessage!({ data: JSON.stringify(event(2, 'release:worker', null, 0.9)) }));
  expect(await screen.findByText('90% left')).toBeInTheDocument();
  await waitFor(() => expect(count('/api/stats')).toBe(before.stats + 1));
  expect(count('/api/frontier')).toBe(before.frontier);
  expect(count('/api/fleet')).toBe(before.fleet);
  expect(count('/api/config')).toBe(before.config);

  act(() => source!.onmessage!({ data: JSON.stringify(event(3, 'release:worker', 0.9, null)) }));
  expect(screen.queryByText('90% left')).toBeNull();
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(count('/api/stats')).toBe(before.stats + 1);
});

test('a malformed or truncated SLO event reconciles only the authorized stats projection', async () => {
  history.replaceState(null, '', '#/dashboards');
  const urls = recordingApi();
  const baseFetch = fetch;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const response = await baseFetch(input);
    if (!pathOf(input).startsWith('/api/stats')) return response;
    const body = await response.json();
    return new Response(JSON.stringify({ ...body, errorBudgets: [
      { slo: 'api-availability', target: 'release:api', remaining: 0.8, observedAt: '2026-09-26T10:00:00Z', sampleTimeStatus: 'valid' },
    ] }));
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor(public url: string) {
      urls.push(`sse:${url}`);
      source = this;
    }
    close() {}
  });

  render(<App />);
  expect(await screen.findByText('80% left')).toBeInTheDocument();
  const count = (path: string) => urls.filter((url) => url === path).length;
  const before = { stats: count('/api/stats'), frontier: count('/api/frontier'), fleet: count('/api/fleet'), config: count('/api/config') };
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T10:00:00Z', kind: 'slo_error_budget', summary: 'SLO sample changed',
    truncated: true, nodeCount: 2, nodes: ['release:api', 'release:other'],
    changes: { 'release:api': { 'health.errorBudget': { old: 0.8, new: 0.4 } } },
  }) }));

  await waitFor(() => expect(count('/api/stats')).toBe(before.stats + 1));
  expect(count('/api/frontier')).toBe(before.frontier);
  expect(count('/api/fleet')).toBe(before.fleet);
  expect(count('/api/config')).toBe(before.config);
});

test('unknown graph events introducing scope and fleet nodes refresh those projections', async () => {
  const urls = recordingApi();
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor(public url: string) {
      urls.push(`sse:${url}`);
      source = this;
    }
    close() {}
  });
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Ready frontier' });
  await treeitem('Workspace one');
  const scopeReads = () => urls.filter((url) => /^\/api\/order\?kind=(Workspace|Repository)(?:&|$)/.test(url)).length;
  const fleetReads = () => urls.filter((url) => url === '/api/fleet').length;
  const graphEvent = (cursor: number, id: string, kind: string) => ({
    schemaVersion: 1, cursor, id: cursor, ts: '2026-09-27T10:00:00Z', kind: 'future_graph_change', summary: 'new resource',
    nodeCount: 1, nodes: [id], changes: { [id]: { kind: { old: null, new: kind } } },
  });

  for (const [cursor, id, kind] of [
    [1, 'workspace/new', 'Workspace'],
    [2, 'repository/new', 'Repository'],
  ] as const) {
    const before = scopeReads();
    act(() => source!.onmessage!({ data: JSON.stringify(graphEvent(cursor, id, kind)) }));
    await waitFor(() => expect(scopeReads()).toBe(before + 3));
  }

  for (const [cursor, id, kind] of [
    [3, 'pipeline/new', 'Pipeline'],
    [4, 'job/new', 'Job'],
  ] as const) {
    const before = fleetReads();
    act(() => source!.onmessage!({ data: JSON.stringify(graphEvent(cursor, id, kind)) }));
    await waitFor(() => expect(fleetReads()).toBe(before + 1));
  }

  const beforeTruncated = fleetReads();
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 5, id: 5, ts: '2026-09-27T10:00:00Z', kind: 'future_graph_change', summary: 'truncated resources',
    truncated: true, nodeCount: 300, nodes: [],
  }) }));
  await waitFor(() => expect(fleetReads()).toBe(beforeTruncated + 1));
});

// Give the two stats consumers a changed authoritative answer, so these refresh checks prove
// rendered convergence as well as a bounded request count.
function recordingRefreshableStats() {
  const urls = recordingApi();
  const base = fetch;
  let delta = 0;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const response = await base(input);
    if (pathOf(input) !== '/api/stats') return response;
    const stats = await response.json();
    return new Response(JSON.stringify({ ...stats, frontierSize: stats.frontierSize + delta,
      byScope: stats.byScope.map((row: { label: string; n: number }) => ({ ...row, n: row.n + delta })) }));
  }));
  return { urls, change: (value: number) => { delta = value; } };
}

test('an unknown graph event with non-kind/status changes reconciles bounded shared projections', async () => {
  const { urls, change } = recordingRefreshableStats();
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor(public url: string) {
      urls.push(`sse:${url}`);
      source = this;
    }
    close() {}
  });
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Ready frontier' });
  await waitFor(async () => {
    expect(nav('Ready frontier')).toHaveTextContent('2');
    expect(await treeitem('Repository one')).toHaveTextContent(/2$/);
  });
  const reads = (path: string) => urls.filter((url) => url === path).length;
  const scopeReads = () => urls.filter((url) => /^\/api\/order\?kind=(Workspace|Repository)(?:&|$)/.test(url)).length;
  const before = { stats: reads('/api/stats'), whoami: reads('/api/whoami'), fleet: reads('/api/fleet'), scope: scopeReads() };

  change(1);
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T10:00:00Z', kind: 'future_graph_change', summary: 'unclassified node',
    nodeCount: 1, nodes: ['workspace/1'], changes: { 'workspace/1': { description: { old: null, new: 'updated' } } },
  }) }));

  await waitFor(() => expect(reads('/api/stats')).toBe(before.stats + 2));
  await waitFor(() => expect(reads('/api/whoami')).toBe(before.whoami + 1));
  await waitFor(() => expect(reads('/api/fleet')).toBe(before.fleet + 1));
  await waitFor(() => expect(scopeReads()).toBe(before.scope + 3));
  await waitFor(async () => {
    expect(nav('Ready frontier')).toHaveTextContent('3');
    expect(await treeitem('Repository one')).toHaveTextContent(/3$/);
  });
});

test('an unknown event refreshes caller identity once when timer tasks render separately', async () => {
  const urls = recordingApi();
  const recordedFetch = fetch;
  let callerTitle = 'Initial caller';
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    if (pathOf(input) === '/api/whoami') {
      urls.push('/api/whoami');
      return new Response(JSON.stringify({ person: 'person/mkh', title: callerTitle,
        authenticated: true, via: 'owner', mode: 'solo', memberships: [] }));
    }
    return recordedFetch(input);
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  render(<App />);
  expect(await screen.findByRole('button', { name: 'Signed in as Initial caller' })).toBeInTheDocument();
  const reads = () => urls.filter((url) => url === '/api/whoami').length;
  const before = reads();
  callerTitle = 'Updated caller';

  vi.useFakeTimers();
  const timers = vi.spyOn(globalThis, 'setTimeout');
  try {
    act(() => source!.onmessage!({ data: JSON.stringify({
      schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T10:00:00Z', kind: 'future_graph_change',
      summary: 'unclassified node', nodeCount: 1, nodes: ['workspace/1'],
      changes: { 'workspace/1': { description: { old: null, new: 'updated' } } },
    }) }));
    // Flush each scheduled task with its own render, as a busy browser may do. The
    // request bound must not depend on React batching distinct timer callbacks.
    const tasks = timers.mock.calls.flatMap(([callback, delay], i) => {
      if (delay !== 250 || typeof callback !== 'function') return [];
      clearTimeout(timers.mock.results[i].value);
      return [callback];
    });
    expect(tasks.length).toBeGreaterThan(0);
    for (const task of tasks) await act(async () => { task(); });
    expect(reads()).toBe(before + 1);
    expect(screen.getByRole('button', { name: 'Signed in as Updated caller' })).toBeInTheDocument();
  } finally {
    timers.mockRestore();
    vi.useRealTimers();
  }
});

test('machine-health events leave an unrelated active list alone while status changes reload it', async () => {
  const urls = recordingApi();
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor(public url: string) {
      urls.push(`sse:${url}`);
      source = this;
    }
    close() {}
  });
  render(<App />);
  fireEvent.click(nav('Issues'));
  fireEvent.click(await screen.findByText('Issue one'));
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx issue/1'));
  fireEvent.keyDown(window, { key: '/' });
  await screen.findByRole('dialog', { name: 'Command palette' });
  const listReads = () => urls.filter((url) => url === '/api/order?kind=Issue').length;
  const contextReads = () => urls.filter((url) => url.startsWith('/api/context/')).length;
  const suggestionReads = () => urls.filter((url) => url === '/api/frontier').length;
  const fleetReads = () => urls.filter((url) => url === '/api/fleet').length;
  const before = { list: listReads(), context: contextReads(), suggestions: suggestionReads(), fleet: fleetReads() };

  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T10:00:00Z', kind: 'machine_health', summary: 'machine sample',
    nodeCount: 1, nodes: ['machine/other'], changes: { 'machine/other': { 'health.cpu': { old: null, new: 0.4 } } },
  }) }));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(listReads()).toBe(before.list);
  expect(contextReads()).toBe(before.context);
  expect(suggestionReads()).toBe(before.suggestions);
  expect(fleetReads()).toBe(before.fleet + 1);

  const fleetBeforeNonFleetKind = fleetReads();
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 2, id: 2, ts: '2026-09-27T10:00:01Z', kind: 'upsert-node', summary: 'issue added',
    nodeCount: 1, nodes: ['issue/new'], changes: { 'issue/new': { kind: { old: null, new: 'Issue' } } },
  }) }));
  await waitFor(() => expect(listReads()).toBe(before.list + 1));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(fleetReads()).toBe(fleetBeforeNonFleetKind);

  const beforeStatus = listReads();
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 3, id: 3, ts: '2026-09-27T10:00:02Z', kind: 'set-status', summary: 'work status changed',
    nodeCount: 1, nodes: ['issue/other'], changes: { 'issue/other': { status: { old: 'open', new: 'done' } } },
  }) }));
  await waitFor(() => expect(listReads()).toBe(beforeStatus + 1));
});

test('source configuration events refresh config sources without reloading dependencies or unrelated projections', async () => {
  history.replaceState(null, '', '#/config');
  const urls = recordingApi();
  const baseFetch = fetch;
  let sourceAdded = false;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = pathOf(input);
    const response = await baseFetch(input);
    if (url === '/api/config') {
      const body = await response.json();
      return new Response(JSON.stringify({
        ...body,
        sources: sourceAdded ? [{ name: 'github:acme/app', kind: 'github', repo: 'acme/app' }] : [],
      }));
    }
    return response;
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor(public url: string) {
      urls.push(`sse:${url}`);
      source = this;
    }
    close() {}
  });

  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Config' });
  const count = (path: string) => urls.filter((url) => url === path).length;
  const countPrefix = (prefix: string) => urls.filter((url) => url.startsWith(prefix)).length;
  await waitFor(() => expect(count('/api/config')).toBeGreaterThan(0));
  const before = {
    config: count('/api/config'),
    sources: count('/api/sources'),
    deps: count('/api/deps'),
    stats: countPrefix('/api/stats'),
    fleet: count('/api/fleet'),
  };
  sourceAdded = true;

  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T10:00:00Z', kind: 'source_config', summary: 'source configuration changed',
  }) }));

  expect(await screen.findByText('github:acme/app')).toBeInTheDocument();
  await waitFor(() => expect(count('/api/config')).toBe(before.config + 1));
  expect(count('/api/sources')).toBe(before.sources + 1);
  expect(count('/api/deps')).toBe(before.deps);
  expect(countPrefix('/api/stats')).toBe(before.stats + 1);
  expect(count('/api/fleet')).toBe(before.fleet);
});

test('source status and forge rate events refresh only their affected live projections', async () => {
  history.replaceState(null, '', '#/config');
  const lastSuccess = new Date().toISOString();
  const urls = recordingApi(['github:acme/app']);
  const baseFetch = fetch;
  let sourceHealthy = false;
  let rateRemaining = 1;
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = pathOf(input);
      const response = await baseFetch(input);
      if (url === '/api/config') {
        const body = await response.json();
        return new Response(JSON.stringify({ ...body, sources: [{ name: 'gh', kind: 'github', repo: 'acme/app' }] }));
      }
      if (url === '/api/sources') {
        return new Response(JSON.stringify({
          sources: [{
            name: 'github:acme/app', config: 'gh', failing: !sourceHealthy, stale: !sourceHealthy,
            hits: 0, charged: 0, items: 0, notModified: 0, bytes: 0,
            ...(sourceHealthy ? { lastSuccess } : { lastError: 'temporary sync error' }),
          }],
          identities: [{ identity: 'installation:1', limit: 10, remaining: rateRemaining, low: false }],
        }));
      }
      if (url.startsWith('/api/stats')) {
        const body = await response.json();
        return new Response(JSON.stringify({ ...body, staleSources: sourceHealthy ? [] : ['github:acme/app'] }));
      }
      return response;
    }),
  );
  vi.stubGlobal(
    'EventSource',
    class {
      onmessage: ((e: { data: string }) => void) | null = null;
      constructor(public url: string) {
        urls.push(`sse:${url}`);
        source = this;
      }
      close() {}
    },
  );

  render(<App />);
  expect(await screen.findByText('failing')).toBeInTheDocument();
  expect(await screen.findByText('1 of 10 left')).toBeInTheDocument();
  expect(await screen.findByText(/Sync is stale for github:acme\/app/)).toBeInTheDocument();
  const count = (path: string) => urls.filter((url) => url === path).length;
  const countPrefix = (prefix: string) => urls.filter((url) => url.startsWith(prefix)).length;
  const beforeStatus = {
    sources: count('/api/sources'), stats: count('/api/stats'), config: count('/api/config'),
    deps: count('/api/deps'), fleet: count('/api/fleet'), frontier: count('/api/frontier'),
  };

  sourceHealthy = true;
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-26T10:00:00Z', kind: 'source_status',
    summary: 'source run recorded', nodes: ['github:acme/app'],
  }) }));
  expect(await screen.findByText(/synced /)).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText(/Sync is stale for github:acme\/app/)).toBeNull());
  expect(count('/api/sources')).toBe(beforeStatus.sources + 1);
  expect(count('/api/stats')).toBe(beforeStatus.stats + 1);
  expect(count('/api/config')).toBe(beforeStatus.config);
  expect(count('/api/deps')).toBe(beforeStatus.deps);
  expect(count('/api/fleet')).toBe(beforeStatus.fleet);
  expect(count('/api/frontier')).toBe(beforeStatus.frontier);

  rateRemaining = 5;
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 2, id: 2, ts: '2026-09-26T10:00:01Z', kind: 'forge_rates', summary: 'forge rates updated',
  }) }));
  expect(await screen.findByText('5 of 10 left')).toBeInTheDocument();
  expect(count('/api/sources')).toBe(beforeStatus.sources + 2);
  expect(count('/api/stats')).toBe(beforeStatus.stats + 1);
  expect(count('/api/config')).toBe(beforeStatus.config);
  expect(count('/api/deps')).toBe(beforeStatus.deps);
  expect(count('/api/fleet')).toBe(beforeStatus.fleet);
  expect(count('/api/frontier')).toBe(beforeStatus.frontier);

  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 3, id: 3, ts: '2026-09-26T10:00:02Z', kind: 'forge_hits',
    summary: 'github:acme/app 1 1 128',
  }) }));
  await waitFor(() => expect(count('/api/sources')).toBe(beforeStatus.sources + 3));
  expect(count('/api/config')).toBe(beforeStatus.config);
  expect(count('/api/deps')).toBe(beforeStatus.deps);
  expect(countPrefix('/api/stats')).toBe(beforeStatus.stats + 1);
  expect(count('/api/fleet')).toBe(beforeStatus.fleet);
  expect(count('/api/frontier')).toBe(beforeStatus.frontier);

  fireEvent.click(nav('Dashboards'));
  await screen.findByRole('heading', { level: 1, name: 'Dashboards' });
  const beforeInactiveConfig = {
    sources: count('/api/sources'), stats: count('/api/stats'), fleet: count('/api/fleet'), frontier: count('/api/frontier'),
  };
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 4, id: 4, ts: '2026-09-26T10:00:03Z', kind: 'forge_hits',
    summary: 'github:acme/app 1 1 128',
  }) }));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(count('/api/sources')).toBe(beforeInactiveConfig.sources);
  expect(count('/api/stats')).toBe(beforeInactiveConfig.stats);
  expect(count('/api/fleet')).toBe(beforeInactiveConfig.fleet);
  expect(count('/api/frontier')).toBe(beforeInactiveConfig.frontier);

  fireEvent.click(nav('Ready frontier'));
  await screen.findByRole('heading', { level: 1, name: 'Ready frontier' });
  const beforeInactiveFrontier = {
    sources: count('/api/sources'), stats: count('/api/stats'), fleet: count('/api/fleet'), frontier: count('/api/frontier'),
  };
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 5, id: 5, ts: '2026-09-26T10:00:04Z', kind: 'forge_rates', summary: 'forge rates updated',
  }) }));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(count('/api/sources')).toBe(beforeInactiveFrontier.sources);
  expect(count('/api/stats')).toBe(beforeInactiveFrontier.stats);
  expect(count('/api/fleet')).toBe(beforeInactiveFrontier.fleet);
  expect(count('/api/frontier')).toBe(beforeInactiveFrontier.frontier);

  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 6, id: 6, ts: '2026-09-26T10:00:05Z', kind: 'source_status',
    summary: 'source run recorded', nodes: ['github:acme/app'],
  }) }));
  await waitFor(() => expect(count('/api/stats')).toBe(beforeInactiveConfig.stats + 1));
  expect(count('/api/sources')).toBe(beforeInactiveConfig.sources);
  expect(count('/api/fleet')).toBe(beforeInactiveConfig.fleet);
  expect(count('/api/frontier')).toBe(beforeInactiveFrontier.frontier);
});

test('progress events refresh only the matching open packet', async () => {
  const urls = stubApi();
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor(public url: string) {
      urls.push(`sse:${url}`);
      source = this;
    }
    close() {}
  });
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Ready frontier' });
  fireEvent.click(await screen.findByText('frontier item'));
  await waitFor(() => expect(urls).toContain('/api/context/frontier'));
  const count = (path: string) => urls.filter((url) => url === path).length;
  const beforeContext = count('/api/context/frontier');
  await waitFor(() => {
    expect(count('/api/fleet')).toBeGreaterThan(0);
    expect(count('/api/whoami')).toBeGreaterThan(0);
    expect(count('/api/order?kind=View')).toBeGreaterThan(0);
  });
  const before = {
    fleet: count('/api/fleet'), whoami: count('/api/whoami'), views: count('/api/order?kind=View'),
    frontier: count('/api/frontier'), stats: count('/api/stats'),
  };

  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T00:00:00Z', kind: 'progress',
    summary: 'unrelated progress', nodes: ['issue/other'], nodeCount: 1,
  }) }));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(count('/api/frontier')).toBe(before.frontier);
  expect(count('/api/stats')).toBe(before.stats);
  expect(count('/api/context/frontier')).toBe(beforeContext);
  expect(count('/api/fleet')).toBe(before.fleet);
  expect(count('/api/whoami')).toBe(before.whoami);
  expect(count('/api/order?kind=View')).toBe(before.views);

  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 2, id: 2, ts: '2026-09-27T00:00:01Z', kind: 'progress',
    summary: 'selected item progress', nodes: ['frontier'], nodeCount: 1,
  }) }));
  await waitFor(() => expect(count('/api/context/frontier')).toBe(beforeContext + 1));
  expect(count('/api/frontier')).toBe(before.frontier);
  expect(count('/api/stats')).toBe(before.stats);
  expect(count('/api/fleet')).toBe(before.fleet);
  expect(count('/api/whoami')).toBe(before.whoami);
  expect(count('/api/order?kind=View')).toBe(before.views);
});

test('Activity renders pushed events without refetching and reconciles after EventSource recovery', async () => {
  history.replaceState(null, '', '#/activity');
  const urls = recordingApi();
  let source: { onmessage: ((e: { data: string }) => void) | null; onerror: (() => void) | null; onopen: (() => void) | null } | undefined;
  vi.stubGlobal(
    'EventSource',
    class {
      onmessage: ((e: { data: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      onopen: (() => void) | null = null;
      constructor(public url: string) {
        urls.push(`sse:${url}`);
        source = this;
      }
      close() {}
    },
  );
  render(<App />);
  await waitFor(() => expect(urls.filter((u) => u === '/api/events?limit=50')).toHaveLength(1));

  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1,
    cursor: 1,
    id: 1,
    ts: '2026-09-26T10:00:00Z',
    kind: 'incident',
    summary: 'incident opened',
  }) }));
  expect(await screen.findByText('incident opened')).toBeInTheDocument();
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(urls.filter((u) => u === '/api/events?limit=50')).toHaveLength(1);

  const sourcesBeforeTelemetry = urls.filter((u) => u === '/api/sources').length;
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1,
    cursor: 2,
    id: 2,
    ts: '2026-09-26T10:00:01Z',
    kind: 'forge_hits',
    summary: 'github:o/r 1 0 0',
  }) }));
  expect(await screen.findByText('github:o/r 1 0 0')).toBeInTheDocument();
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(urls.filter((u) => u === '/api/sources')).toHaveLength(sourcesBeforeTelemetry);

  act(() => source!.onopen!());
  act(() => source!.onerror!());
  act(() => source!.onopen!());
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(urls.filter((u) => u === '/api/events?limit=50')).toHaveLength(2);
});

test('a watch reset refreshes the active snapshots, clears pushed Activity rows, and keeps the document open', async () => {
  const urls = recordingApi();
  const baseFetch = fetch;
  let frontierReads = 0;
  let eventReads = 0;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = pathOf(input);
    if (url === '/api/frontier') {
      frontierReads++;
      urls.push(url);
      return new Response(JSON.stringify({ items: [{ id: 'issue/1', kind: 'Issue', title: `frontier snapshot ${frontierReads}`, status: 'open', blockedBy: 0, unblocks: 0 }] }));
    }
    if (url === '/api/events?limit=50') {
      eventReads++;
      urls.push(url);
      return new Response(JSON.stringify({ events: [] }));
    }
    return baseFetch(input);
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal(
    'EventSource',
    class {
      onmessage: ((e: { data: string }) => void) | null = null;
      constructor(public url: string) {
        urls.push(`sse:${url}`);
        source = this;
      }
      close() {}
    },
  );
  let beforeUnload = 0;
  const onBeforeUnload = () => beforeUnload++;
  window.addEventListener('beforeunload', onBeforeUnload);
  render(<App />);
  await screen.findByText('frontier snapshot 1');
  act(() => source!.onmessage!({ data: JSON.stringify({ schemaVersion: 1, cursor: 1, id: 1, ts: 't', kind: 'reset', summary: '' }) }));
  await screen.findByText('frontier snapshot 2');
  expect(frontierReads).toBe(2);

  fireEvent.click(nav('Activity'));
  await screen.findByText('No activity yet');
  expect(eventReads).toBe(1);
  act(() => source!.onmessage!({ data: JSON.stringify({ schemaVersion: 1, cursor: 2, id: 2, ts: 't', kind: 'incident', summary: 'pushed before reset' }) }));
  expect(await screen.findByText('pushed before reset')).toBeInTheDocument();
  act(() => source!.onmessage!({ data: JSON.stringify({ schemaVersion: 1, cursor: 0, id: 0, ts: 't', kind: 'reset', summary: '' }) }));
  await waitFor(() => expect(eventReads).toBe(2));
  await screen.findByText('No activity yet');
  expect(screen.getByRole('heading', { level: 1, name: 'Activity' })).toBeInTheDocument();
  expect(beforeUnload).toBe(0);
  window.removeEventListener('beforeunload', onBeforeUnload);
});

test('the watch bootstrap replaces an in-flight initial snapshot without a page refresh', async () => {
  const urls = stubApi();
  const baseFetch = fetch;
  const resolveFrontier: ((response: Response) => void)[] = [];
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
    const url = pathOf(input);
    if (url === '/api/frontier') {
      urls.push(url);
      return new Promise<Response>((resolve) => resolveFrontier.push(resolve));
    }
    return baseFetch(input);
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor(public url: string) {
      urls.push(`sse:${url}`);
      source = this;
    }
    close() {}
  });
  let beforeUnload = 0;
  const onBeforeUnload = () => beforeUnload++;
  window.addEventListener('beforeunload', onBeforeUnload);
  render(<App />);
  await waitFor(() => expect(resolveFrontier).toHaveLength(1));

  act(() => source!.onmessage!({ data: JSON.stringify({ schemaVersion: 1, cursor: 1, id: 1, ts: '', kind: 'bootstrap' }) }));
  await waitFor(() => expect(resolveFrontier).toHaveLength(2));
  await act(async () => resolveFrontier[1](new Response(JSON.stringify({ items: [
    { id: 'issue/fresh', kind: 'Issue', title: 'fresh snapshot', status: 'open', blockedBy: 0, unblocks: 0 },
  ] }))));
  expect(await screen.findByText('fresh snapshot')).toBeInTheDocument();

  await act(async () => resolveFrontier[0](new Response(JSON.stringify({ items: [
    { id: 'issue/stale', kind: 'Issue', title: 'stale snapshot', status: 'open', blockedBy: 0, unblocks: 0 },
  ] }))));
  expect(screen.getByText('fresh snapshot')).toBeInTheDocument();
  expect(screen.queryByText('stale snapshot')).toBeNull();
  expect(urls.filter((url) => url === '/api/frontier')).toHaveLength(2);
  expect(beforeUnload).toBe(0);
  window.removeEventListener('beforeunload', onBeforeUnload);
});

test('a failing fleet request shows an error in the strip, not an empty fleet', async () => {
  const urls = recordingApi();
  const ok = fetch;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => (pathOf(input) === '/api/fleet' ? new Response('down', { status: 502 }) : ok(input))));
  render(<App />);
  const strip = screen.getByRole('contentinfo', { name: 'Fleet' });
  await waitFor(() => expect(within(strip).getByRole('alert')).toHaveTextContent('fleet request failed: 502'));
  expect(urls).toContain('/api/frontier');
});

test('Order and Activity are reachable from the rail', async () => {
  const urls = recordingApi();
  render(<App />);
  fireEvent.click(nav('Order'));
  await screen.findByText('Issue one');
  expect(urls).toContain('/api/order?kind=Issue');
  fireEvent.click(nav('Activity'));
  await waitFor(() => expect(urls).toContain('/api/events?limit=50'));
});

test('an Order row opens the drawer: a Release opens its plan, any other kind its context packet', async () => {
  const urls = recordingApi();
  render(<App />);
  fireEvent.click(nav('Order'));
  fireEvent.click(await screen.findByText('Issue one'));
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx issue/1'));
  fireEvent.click(within(screen.getByRole('group', { name: 'Kind' })).getByRole('button', { name: 'Release' }));
  fireEvent.click(await screen.findByText('Release one'));
  await waitFor(() => expect(drawer()).toHaveTextContent('release plan title'));
  expect(urls).toContain('/api/release/release%2F1');
});

test('Dashboards loads the scope counts', async () => {
  const urls = recordingApi();
  render(<App />);
  fireEvent.click(nav('Dashboards'));
  expect(location.hash).toBe('#/dashboards');
  await waitFor(() => expect(urls).toContain('/api/stats'));
});

test('theme and mode switch on <html>, where the colour roles key off them, and persist', async () => {
  recordingApi();
  render(<App />);
  const root = document.documentElement;
  expect(root.dataset.theme).toBe('observatory');
  expect(root.dataset.mode).toBe('dark');
  expect(screen.getByRole('option', { name: 'Atelier' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Theme'), { target: { value: 'terminal' } });
  fireEvent.click(screen.getByRole('button', { name: 'Toggle light or dark mode' }));
  expect(root.dataset.theme).toBe('terminal');
  expect(root.dataset.mode).toBe('light');
  expect(screen.getByRole('button', { name: 'Toggle light or dark mode' })).toHaveAttribute('aria-pressed', 'true');
  expect(localStorage.getItem('rice.theme')).toBe('terminal');
  expect(localStorage.getItem('rice.mode')).toBe('light');
});

test('the stored theme is on <html> from mount, so every portal (the palette too) takes it', async () => {
  localStorage.setItem('rice.mode', 'light');
  recordingApi();
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', metaKey: true });
  const dialog = await screen.findByRole('dialog', { name: 'Command palette' });
  expect(dialog.closest('[data-mode]')).toHaveAttribute('data-mode', 'light');
});

test('scopeTree lists each Repository once, under the innermost Workspace listing it', () => {
  const it = (id: string, kind: string) => ({ id, kind, title: id, status: 'active', blockedBy: 0, unblocks: 0 });
  const [outer, inner] = [it('ws/outer', 'Workspace'), it('ws/inner', 'Workspace')];
  const [r, s2, t] = [it('repo/r', 'Repository'), it('repo/s', 'Repository'), it('repo/t', 'Repository')];
  // inner is part-of outer, so outer's transitive lookup also lists inner's repo/r.
  const rows = scopeTree([outer, inner], [r, s2, t], [[r, s2], [r]]);
  expect(rows.map((x) => `${x.level} ${x.id}`)).toEqual(['1 ', '2 ws/outer', '3 repo/s', '2 ws/inner', '3 repo/r', '2 repo/t']);
  expect(crumbsOf(rows, 'repo/r').map((c) => c.id)).toEqual(['', 'ws/inner', 'repo/r']);
  expect(crumbsOf(rows, 'repo/t').map((c) => c.id)).toEqual(['', 'repo/t']);
  expect(crumbsOf(rows, 'gone').map((c) => c.id)).toEqual(['']);
  expect(openWorkOf({ openWork: [{ label: 'Issue', n: 2 }, { label: 'Plan', n: 1 }] } as Parameters<typeof openWorkOf>[0])).toBe(3);
});

test('a value-free Workspace title invalidation refetches the scope tree', async () => {
  const urls = recordingApi();
  let workspaceTitle = 'Workspace one';
  const recordedFetch = fetch;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const response = await recordedFetch(input);
    if (!pathOf(input).startsWith('/api/order?kind=Workspace')) return response;
    const body = await response.json();
    return new Response(JSON.stringify({ ...body, ordered: body.ordered.map((row: { title: string }) => ({ ...row, title: workspaceTitle })) }));
  }));
  let source: { onmessage: ((e: unknown) => void) | null } | undefined;
  vi.stubGlobal(
    'EventSource',
    class {
      onmessage: ((e: unknown) => void) | null = null;
      constructor(public url: string) {
        source = this;
      }
      close() {}
    },
  );
  render(<App />);
  await treeitem('Workspace one');
  fireEvent.click(nav('Issues'));
  await waitFor(() => expect(location.hash).toContain('Issue'));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  const scopeReads = () => urls.filter((url) => /^\/api\/order\?kind=(Workspace|Repository)(?:&|$)/.test(url)).length;
  const before = scopeReads();
  workspaceTitle = 'Workspace live';

  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T10:00:00Z', kind: 'title_update', summary: 'Workspace title changed',
    nodeCount: 1, nodes: ['workspace/1'],
  }) }));
  await treeitem('Workspace live');
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(scopeReads()).toBe(before + 3);
});

test('after a scope change the rail never shows the previous scope counts', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = pathOf(input);
      if (url === '/api/fleet') return emptyFleet();
      if (url === '/api/stats') return new Response(JSON.stringify({ scope: '', total: 9, frontierSize: 2, blocked: 0, openWork: [], byKind: [{ label: 'Issue', n: 5 }], byStatus: [] }));
      if (url.startsWith('/api/stats')) return new Response('stats down', { status: 500 });
      if (url.startsWith('/api/order')) {
        const k = new URLSearchParams(url.split('?')[1]).get('kind') ?? '';
        return new Response(JSON.stringify({ ordered: [{ id: `${k.toLowerCase()}/1`, kind: k, title: `${k} one`, status: 'open', blockedBy: 0, unblocks: 0 }], cyclic: [] }));
      }
      return new Response(JSON.stringify({ items: [] }));
    }),
  );
  render(<App />);
  await waitFor(() => expect(nav('Issues')).toHaveTextContent('5'));
  fireEvent.click(await treeitem('Workspace one'));
  await waitFor(() => expect(nav('Issues')).not.toHaveTextContent('5'));
});

test('the search field opens the palette, which searches the chosen scope; a found item opens in the drawer', async () => {
  const urls = recordingApi();
  render(<App />);
  fireEvent.click(await treeitem('Workspace one'));
  fireEvent.click(screen.getByRole('button', { name: /Search items, repos, people/ }));
  const dialog = await screen.findByRole('dialog', { name: 'Command palette' });
  fireEvent.change(within(dialog).getByPlaceholderText(/Search items/), { target: { value: 'found' } });
  fireEvent.click(await within(dialog).findByText('found item'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx issue/9'));
  expect(urls).toContain('/api/search?q=found&scope=workspace%2F1');
});

test('/ opens the palette (not while typing); a command moves to its screen; a scope re-scopes', async () => {
  recordingApi();
  render(<App />);
  const input = screen.getByLabelText('Theme');
  fireEvent.keyDown(input, { key: '/' });
  fireEvent.keyDown(window, { key: '/', ctrlKey: true });
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.keyDown(window, { key: '/' });
  let dialog = await screen.findByRole('dialog', { name: 'Command palette' });
  fireEvent.click(within(dialog).getByText('Go to Activity'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(location.hash).toBe('#/activity');
  expect(nav('Activity')).toHaveAttribute('aria-current', 'page');
  await treeitem('Workspace one');
  fireEvent.keyDown(window, { key: '/' });
  dialog = await screen.findByRole('dialog', { name: 'Command palette' });
  fireEvent.click(within(dialog).getByText('Workspace one'));
  await waitFor(() => expect(localStorage.getItem('rice.scope')).toBe('workspace/1'));
});

test('the wordmark goes home to the Ready frontier', async () => {
  history.replaceState(null, '', '#/activity');
  recordingApi();
  render(<App />);
  fireEvent.click(screen.getByRole('link', { name: 'rice-observe' }));
  expect(location.hash).toBe('#/frontier');
});

// Saved views (config) and mirrored boards are extras on the rail: when either request fails the
// built-in entries and the open list still work.
test('when saved views and boards fail to load, the rail and the open list still work', async () => {
  const urls = recordingApi();
  const ok = fetch;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = pathOf(input);
      if (url.startsWith('/api/config') || url === '/api/order?kind=View') {
        urls.push(`failed:${url}`);
        return new Response('down', { status: 500 });
      }
      return ok(input);
    }),
  );
  render(<App />);
  await waitFor(() => expect(urls).toEqual(expect.arrayContaining(['failed:/api/config', 'failed:/api/order?kind=View'])));
  fireEvent.click(nav('Issues'));
  await screen.findByText('Issue one');
  expect(within(screen.getByRole('group', { name: 'Views' })).getAllByRole('link').map((b) => b.textContent)).toEqual(expect.arrayContaining(['Graph', 'Dashboards']));
});

test('saved view sidebar updates preserve the pinned query until its fields or live revision change', async () => {
  wide();
  localStorage.setItem('rice.scope', 'workspace/1');
  history.replaceState(null, '', '#/view:pinned');
  const urls = recordingApi();
  const baseFetch = fetch;
  let views: SavedView[] = [{ id: 'pinned', title: 'Pinned work', op: 'order', kind: 'Issue', scope: 'workspace/alpha' }];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = pathOf(input);
    if (url === '/api/config') {
      urls.push(url);
      return new Response(JSON.stringify({ mode: 'solo', sources: [], views }));
    }
    if (url === '/api/views' && init?.method === 'POST') {
      views = [...views, JSON.parse(String(init.body))];
      return new Response('{}');
    }
    return baseFetch(input);
  }));
  let source: { onmessage: ((event: { data: string }) => void) | null } | undefined;
  let streams = 0;
  vi.stubGlobal('EventSource', class {
    onmessage: ((event: { data: string }) => void) | null = null;
    constructor() { source = this; streams++; }
    close() {}
  });
  const mounted = render(<App />);
  const originalDocument = document.documentElement;
  await screen.findByRole('heading', { name: 'Pinned work', level: 1 });
  fireEvent.click(await screen.findByText('Issue one'));
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx issue/1'));
  const originalDrawer = drawer();
  await treeitem('Workspace one');
  const count = (url: string) => urls.filter((value) => value === url).length;
  const pinnedQuery = '/api/order?kind=Issue&scope=workspace%2Falpha';
  const before = { pinned: count(pinnedQuery), config: count('/api/config'), packet: count('/api/context/issue%2F1') };
  const unchanged = () => {
    expect(count(pinnedQuery)).toBe(before.pinned);
    expect(count('/api/context/issue%2F1')).toBe(before.packet);
    expect(location.hash).toBe('#/view:pinned');
    expect(localStorage.getItem('rice.scope')).toBe('workspace/1');
    expect(crumbs()).toHaveTextContent('Workspace one');
    expect(drawer()).toBe(originalDrawer);
    expect(drawer()).toHaveTextContent('ctx issue/1');
    expect(document.documentElement).toBe(originalDocument);
    expect(mounted.container).toBeInTheDocument();
    expect(streams).toBe(1);
  };
  fireEvent.change(screen.getByLabelText('View name'), { target: { value: 'Another view' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save view' }));
  await screen.findByRole('link', { name: 'Another view' });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  unchanged();
  expect(count('/api/config')).toBe(before.config);

  const emitView = (id: number) => act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: id, id, ts: '2026-10-05T00:00:00Z', kind: 'view', summary: 'saved view added',
  }) }));
  views = [...views, { id: 'remote', title: 'Remote saved view', op: 'frontier' }];
  emitView(1);
  await screen.findByRole('link', { name: 'Remote saved view' });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
  unchanged();
  expect(count('/api/config')).toBe(before.config + 1);

  // An actual pinned-query replacement still reads the new endpoint.
  views = views.map((view) => view.id === 'pinned' ? { ...view, kind: 'Plan', scope: 'workspace/beta' } : view);
  emitView(2);
  await screen.findByText('Plan one');
  const changedQuery = '/api/order?kind=Plan&scope=workspace%2Fbeta';
  expect(count(changedQuery)).toBe(1);
  expect(count(pinnedQuery)).toBe(before.pinned);
  // A normal graph refresh still reconciles the unchanged query.
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 3, id: 3, ts: '2026-10-05T00:00:01Z', kind: 'set-status', summary: 'status changed',
  }) }));
  await waitFor(() => expect(count(changedQuery)).toBe(2));
});

// The configured views load once at startup. A view saved before that answer lands must survive it:
// the answer adds the configured views, it does not replace the rail's list.
test('a view saved before the configured views load stays in the rail beside them, and opens', async () => {
  recordingApi();
  const ok = fetch;
  let answer!: () => void;
  const configAnswered = new Promise<void>((r) => (answer = r));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      if (!pathOf(input).startsWith('/api/config')) return ok(input);
      await configAnswered;
      const views = [{ id: 'configured', title: 'Configured view', op: 'frontier' }];
      return new Response(JSON.stringify({ mode: 'solo', isolation: 'shared', addr: ':1', storePath: 'x.db', sources: [], slos: [], views }));
    }),
  );
  render(<App />);
  fireEvent.change(screen.getByLabelText('View name'), { target: { value: 'My frontier' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save view' }));
  const views = screen.getByRole('group', { name: 'Views' });
  await within(views).findByRole('link', { name: /^My frontier/ });
  answer();
  await within(views).findByRole('link', { name: /^Configured view/ });
  fireEvent.click(within(views).getByRole('link', { name: /^My frontier/ }));
  expect(location.hash).toBe('#/view%3Amy-frontier');
  expect(await screen.findByRole('heading', { level: 1, name: 'My frontier' })).toBeInTheDocument();
});

test('the Runners and Machines screens read the fleet; a runner drawer says why it is offline, a machine drawer shows its facts', async () => {
  let fleetReads = 0;
  const machine = { id: 'agent:mkh-pc', kind: 'Machine', title: 'mkh-pc', status: 'up', blockedBy: 0, unblocks: 0 };
  const down = { id: 'agent:mkh-pc-2', kind: 'Runner', title: 'mkh-pc-2', status: 'offline', blockedBy: 0, unblocks: 0 };
  // Keep this on the healthy SSE path; without EventSource the fallback deliberately reconciles every second.
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    close() {}
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = pathOf(input);
      if (url === '/api/fleet') {
        fleetReads++;
        return new Response(
          JSON.stringify({
            machines: [
              {
                machine,
                runners: [{ id: 'agent:mkh-pc-nvme-1', kind: 'Runner', title: 'mkh-pc-nvme-1', status: 'busy', blockedBy: 0, unblocks: 0 }, down],
                capabilities: [],
                health: {},
                healthy: true,
                queued: {},
                runnerState: {
                  'agent:mkh-pc-nvme-1': { unit: 'nvme-1.service', lastSeen: '2026-09-23T11:59:30Z', tier: 'big', pool: 'nvme', labels: [], job: { repo: 'o/r' }, disk: null },
                  'agent:mkh-pc-2': { unit: 'r2.service', labels: [], job: null, disk: null, offlineReason: 'machine down' },
                },
                facts: { os: 'linux', arch: 'amd64', cpuModel: 'Ryzen', cores: 32, memoryBytes: 0, cpuSingle: 1, cpuMulti: 2, disks: [], measuredAt: 't0' },
              },
            ],
            queueDepth: 0,
            unhealthy: [],
            pipelines: { running: 0, passed: 0, failed: 0 },
          }),
        );
      }
      if (url.startsWith('/api/context/')) return new Response(JSON.stringify({ item: url.endsWith(encodeURIComponent(down.id)) ? down : machine, blockers: [], related: [], links: [] }));
      return new Response(JSON.stringify({ items: [] }));
    }),
  );
  render(<App />);
  fireEvent.click(nav('Runners'));
  const runners = await screen.findByRole('table', { name: 'Runners' });
  expect(runners).toHaveTextContent('big / nvme');
  expect(runners).toHaveTextContent('o/r');
  fireEvent.click(within(runners).getAllByRole('row')[2]);
  await waitFor(() => expect(within(screen.getByLabelText('Item fields')).getByText('machine down')).toHaveAttribute('title', 'Offline: machine down'));
  fireEvent.click(nav('Machines'));
  const machines = await screen.findByRole('table', { name: 'Machines' });
  const fleetReadsBeforeSelection = fleetReads;
  fireEvent.click(within(machines).getAllByRole('row')[1]);
  expect(await screen.findByRole('region', { name: 'Machine facts' })).toHaveTextContent('linux/amd64 · Ryzen · 32 cores');
  await waitFor(() => expect(fleetReads).toBe(fleetReadsBeforeSelection + 1));
});

test('the palette sees all results on the search page, which searches the scope and keeps the query in the URL', async () => {
  const urls = recordingApi();
  render(<App />);
  fireEvent.click(await treeitem('Workspace one'));
  fireEvent.keyDown(window, { key: '/' });
  const dialog = await screen.findByRole('dialog', { name: 'Command palette' });
  fireEvent.change(within(dialog).getByPlaceholderText(/Search items/), { target: { value: 'found it' } });
  fireEvent.click(await within(dialog).findByText('See all results for "found it"'));
  await screen.findByRole('heading', { level: 1, name: 'Results for "found it"' });
  expect(location.hash).toBe('#/search?q=found+it');
  await screen.findByText('found item');
  expect(urls).toContain('/api/search?q=found%20it&scope=workspace%2F1');
  // The results page is no rail entry.
  expect(nav('Ready frontier')).not.toHaveAttribute('aria-current');
  // A new query from the page's own field moves the URL.
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'other' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await screen.findByRole('heading', { level: 1, name: 'Results for "other"' });
  expect(location.hash).toBe('#/search?q=other');
});

test('a search link opens the results page from the URL', async () => {
  history.replaceState(null, '', '#/search?q=found');
  recordingApi();
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Results for "found"' });
  await screen.findByText('found item');
});

test('a pushed matching mutation refreshes the open Search query without a page reload', async () => {
  history.replaceState(null, '', '#/search?q=needle');
  const urls = recordingApi();
  const baseFetch = fetch;
  let resultTitle = 'needle result before';
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = pathOf(input);
    if (!url.startsWith('/api/search')) return baseFetch(input);
    urls.push(url);
    return new Response(JSON.stringify({ items: [{ id: 'issue/matching', kind: 'Issue', title: resultTitle, status: 'open', blockedBy: 0, unblocks: 0 }] }));
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor(public url: string) {
      urls.push(`sse:${url}`);
      source = this;
    }
    close() {}
  });
  let beforeUnload = 0;
  const onBeforeUnload = () => beforeUnload++;
  window.addEventListener('beforeunload', onBeforeUnload);

  render(<App />);
  await screen.findByText('needle result before');
  const searchReadsBefore = urls.filter((url) => url.startsWith('/api/search')).length;
  resultTitle = 'needle result pushed';
  act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor: 1, id: 1, ts: '2026-09-27T10:00:00Z', kind: 'title_update', summary: 'matching result changed',
    nodeCount: 1, nodes: ['issue/matching'],
  }) }));

  expect(await screen.findByText('needle result pushed')).toBeInTheDocument();
  await waitFor(() => expect(urls.filter((url) => url.startsWith('/api/search'))).toHaveLength(searchReadsBefore + 1));
  expect(location.hash).toBe('#/search?q=needle');
  expect(beforeUnload).toBe(0);
  window.removeEventListener('beforeunload', onBeforeUnload);
});

// The kind vocabulary, read from DESIGN.md section 4 (TestDesignListsTheVocabulary holds it equal to the
// Go vocabulary), and a forge-shaped id per kind: colons and slashes, as github:o/r:pipeline/31867609156.
const KINDS = readFileSync('../docs/design/od/unified/DESIGN.md', 'utf8') // vitest runs in web/
  .match(/\*\*Kinds:\*\*(.*)/)![1]
  .replace(/\.\s*$/, '')
  .split(',')
  .map((k) => k.trim());
const kindRow = (kind: string) => ({ id: `github:o/r:${kind.toLowerCase()}/31867609156`, kind, title: `${kind} hit`, status: 'open', blockedBy: 0, unblocks: 0 });

// searchKinds answers search with one result per given kind, and each packet with that kind.
function searchKinds(kinds: string[]) {
  recordingApi();
  const base = fetch;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = pathOf(input);
      if (url.startsWith('/api/search')) return new Response(JSON.stringify({ items: kinds.map(kindRow) }));
      if (url.startsWith('/api/context/')) {
        const id = decodeURIComponent(url.slice('/api/context/'.length));
        return new Response(JSON.stringify({ item: kindRow(kinds.find((k) => kindRow(k).id === id)!), blockers: [], related: [], links: [] }));
      }
      return base(input);
    }),
  );
}
const drawerShows = (id: string) => [...drawer().querySelectorAll('[title]')].some((e) => e.getAttribute('title') === id);

test('every kind in the vocabulary opens from search in the drawer', async () => {
  expect(KINDS).toContain('Pipeline');
  searchKinds(KINDS);
  history.replaceState(null, '', '#/search?q=hit');
  render(<App />);
  await screen.findByText('Pipeline hit');
  for (const kind of KINDS) {
    const id = kindRow(kind).id;
    fireEvent.click(document.querySelector(`main tbody tr[data-id="${CSS.escape(id)}"]`)!);
    await waitFor(() => expect(drawerShows(id), `${kind} packet in the drawer`).toBe(true));
  }
}, 30_000); // one packet per kind (28): about 0.7 s alone, several seconds under the coverage run's load

// e747657 feature/search: ArrowDown from the field, ArrowDown again onto a Pipeline, Enter opens its packet.
// Below 1440px the arrows only move the selection; Enter is what slides the packet in.
test('Enter on a Pipeline search result opens its packet in the drawer', async () => {
  searchKinds(['Runner', 'Pipeline', 'Issue']);
  history.replaceState(null, '', '#/search?q=hit');
  render(<App />);
  const field = await screen.findByRole('searchbox', { name: 'Search' });
  const rows = () => [...document.querySelectorAll<HTMLElement>('main tbody tr[aria-selected]')];
  const pipe = kindRow('Pipeline').id;
  await waitFor(() => expect(rows().map((r) => r.dataset.id)).toContain(pipe));
  const at = rows().findIndex((r) => r.dataset.id === pipe);
  const was = rows().findIndex((r) => r.getAttribute('aria-selected') === 'true');
  fireEvent.keyDown(field, { key: 'ArrowDown' });
  for (let i = was + 1; i < at; i++) fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
  await waitFor(() => expect((document.activeElement as HTMLElement).dataset.id).toBe(pipe));
  expect(drawer()).toHaveAttribute('inert');
  fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
  expect(drawer()).not.toHaveAttribute('inert');
  await waitFor(() => expect(drawerShows(pipe)).toBe(true));
});

test('node pages: People lists Persons, and a Person page scopes, graphs and filters Activity to them', async () => {
  recordingApi();
  // A context packet takes its kind from the id's prefix (person/1 is a Person).
  const base = fetch;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = pathOf(input);
      if (url.startsWith('/api/context/')) {
        const id = decodeURIComponent(url.slice('/api/context/'.length));
        const kind = id[0].toUpperCase() + id.slice(1, id.indexOf('/'));
        return new Response(JSON.stringify({ item: { id, kind, title: `ctx ${id}`, status: 'active', blockedBy: 0, unblocks: 0 }, blockers: [], related: [], links: [] }));
      }
      return base(input);
    }),
  );
  render(<App />);
  for (const label of ['Specs', 'Projects', 'Workspaces', 'Jobs', 'Deployments', 'People', 'Teams']) expect(nav(label)).toBeInTheDocument();
  fireEvent.click(nav('People'));
  fireEvent.click(await screen.findByText('Person one'));
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx person/1'));
  fireEvent.click(within(drawer()).getByRole('button', { name: 'See activity' }));
  await waitFor(() => expect(location.hash).toBe('#/activity?actor=person%2F1'));
  await waitFor(() => expect(screen.getByLabelText('Actor')).toHaveValue('person/1'));
  fireEvent.click(nav('Workspaces'));
  fireEvent.click(await screen.findByText('Workspace one', { selector: '[data-testid=item-title]' }));
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx workspace/1'));
  fireEvent.click(within(drawer()).getByRole('button', { name: 'Open in graph' }));
  await waitFor(() => expect(location.hash).toBe('#/graph'));
  await waitFor(() => expect(drawer()).toHaveTextContent('ctx workspace/1'));
  fireEvent.click(within(drawer()).getByRole('button', { name: 'Scope to this' }));
  await waitFor(() => expect(localStorage.getItem('rice.scope')).toBe('workspace/1'));
});

test('claim and holder release refresh the frontier, aggregate counts and fleet', async () => {
  const { urls, change } = recordingRefreshableStats();
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  render(<App />);
  const count = (path: string) => urls.filter((url) => url === path).length;
  await waitFor(async () => {
    expect(count('/api/frontier')).toBeGreaterThan(0);
    expect(count('/api/stats')).toBeGreaterThan(0);
    expect(count('/api/fleet')).toBeGreaterThan(0);
    expect(nav('Ready frontier')).toHaveTextContent('2');
    expect(await treeitem('Repository one')).toHaveTextContent(/2$/);
  });
  const before = { frontier: count('/api/frontier'), stats: count('/api/stats'), fleet: count('/api/fleet') };
  const push = (cursor: number, kind: 'claim' | 'release-claim') => act(() => source!.onmessage!({ data: JSON.stringify({
    schemaVersion: 1, cursor, id: cursor, ts: '2026-09-27T00:00:00Z', kind, summary: kind,
    nodeCount: 2, nodes: ['issue/1', 'person/alice'],
  }) }));

  change(-1);
  push(1, 'claim');
  await waitFor(() => {
    expect(count('/api/frontier')).toBe(before.frontier + 1);
    expect(count('/api/stats')).toBe(before.stats + 2);
    expect(count('/api/fleet')).toBe(before.fleet + 1);
  });
  await waitFor(async () => {
    expect(nav('Ready frontier')).toHaveTextContent('1');
    expect(await treeitem('Repository one')).toHaveTextContent(/1$/);
  });
  const afterClaim = { frontier: count('/api/frontier'), stats: count('/api/stats'), fleet: count('/api/fleet') };
  change(0);
  push(2, 'release-claim');
  await waitFor(() => {
    expect(count('/api/frontier')).toBe(afterClaim.frontier + 1);
    expect(count('/api/stats')).toBe(afterClaim.stats + 2);
    expect(count('/api/fleet')).toBe(afterClaim.fleet + 1);
  });
  await waitFor(async () => {
    expect(nav('Ready frontier')).toHaveTextContent('2');
    expect(await treeitem('Repository one')).toHaveTextContent(/2$/);
  });
});

// Adapter field changes and file completion share one mounted reconciliation, without resetting navigation.
test('knowledge field update refreshes selected content and aggregates without unrelated reads or draft changes', async () => {
  wide();
  localStorage.setItem('rice.scope', 'workspace/1');
  history.replaceState(null, '', '#/Issue');
  const urls = recordingApi();
  const baseFetch = fetch;
  let updated = false;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = pathOf(input);
    const response = await baseFetch(input);
    if (url.startsWith('/api/events?')) return new Response(JSON.stringify({events:[{id:1,ts:'2026-10-05T00:00:00Z',kind:'knowledge',summary:updated?'Updated file history':'Original file history',nodes:['issue/1']}]}));
    if (url.startsWith('/api/context/')) {
      const body = await response.json();
      body.item.title = updated ? 'Updated knowledge' : 'Original knowledge';
      body.item.status = updated ? 'resolved' : 'open';
      return new Response(JSON.stringify(body));
    }
    if (url.startsWith('/api/order?kind=Issue')) {
      const body = await response.json();
      body.ordered[0].title = updated ? 'Updated knowledge' : 'Issue one';
      body.ordered[0].status = updated ? 'resolved' : 'open';
      return new Response(JSON.stringify(body));
    }
    return response;
  }));
  let source: { onmessage: ((e: { data: string }) => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  render(<App />);
  fireEvent.click(await within(screen.getByRole('main')).findByText('Issue one'));
  await waitFor(() => expect(drawer()).toHaveTextContent('Original knowledge'));
  fireEvent.click(within(drawer()).getByText('Edit', {selector:'summary'}));
  await within(drawer()).findByRole('heading', {name:/^History/});
  fireEvent.change(document.getElementById('act-target')!, {target:{value:'Unsubmitted draft'}});
  await waitFor(() => expect(urls.some(u=>u.includes('q=Unsubmitted'))).toBe(true));
  await act(async () => new Promise(resolve => setTimeout(resolve, 350)));
  const start = urls.length;
  updated = true;
  act(() => {
    source!.onmessage!({data:JSON.stringify({schemaVersion:1,cursor:1,id:1,ts:'2026-10-05T00:00:00Z',summary:'synced 2 items from kb',kind:'knowledge_sync',nodes:['issue/1','kb:folder'],nodeCount:2})});
    source!.onmessage!({data:JSON.stringify({schemaVersion:1,cursor:2,id:2,ts:'2026-10-05T00:00:00Z',summary:'updated file in kb',kind:'knowledge',actor:'person/alice',nodes:['issue/1'],nodeCount:1})});
  });
  await waitFor(() => expect(drawer()).toHaveTextContent('Updated knowledge'));
  await act(async () => new Promise(resolve => setTimeout(resolve, 350)));
  const reads = urls.slice(start).filter(u=>!u.startsWith('sse:'));
  expect(reads.filter(u=>u.startsWith('/api/order?kind=Issue'))).toHaveLength(1);
  expect(reads.filter(u=>u.startsWith('/api/context/'))).toHaveLength(1);
  expect(reads.filter(u=>u.startsWith('/api/events?'))).toHaveLength(1);
  expect(reads.filter(u=>u.startsWith('/api/similar?'))).toHaveLength(1);
  expect(reads.filter(u=>u === '/api/stats')).toHaveLength(1);
  expect(reads.filter(u=>u === '/api/stats?scope=workspace%2F1')).toHaveLength(1);
  expect(reads.filter(u=>!u.startsWith('/api/order?kind=Issue')&&!u.startsWith('/api/context/')&&!u.startsWith('/api/events?')&&!u.startsWith('/api/similar?')&&!u.startsWith('/api/stats'))).toEqual([]);
  expect(document.getElementById('act-target')).toHaveValue('Unsubmitted draft');
  // An edit outside the selected packet can change link choices and Similar membership.
  const elsewhereStart = urls.length;
  act(() => source!.onmessage!({data:JSON.stringify({schemaVersion:1,cursor:3,id:3,ts:'2026-10-05T00:00:01Z',summary:'synced other file',kind:'knowledge_sync',nodes:['issue/other','kb:folder'],nodeCount:2})}));
  await act(async () => new Promise(resolve => setTimeout(resolve, 350)));
  const elsewhere = urls.slice(elsewhereStart);
  expect(elsewhere.filter(u=>u.startsWith('/api/search?'))).toHaveLength(1);
  expect(elsewhere.filter(u=>u.startsWith('/api/similar?'))).toHaveLength(1);
  expect(elsewhere.filter(u=>u.startsWith('/api/context/')||u.startsWith('/api/events?')||u.includes('kind=Person')||u.includes('kind=Team'))).toEqual([]);
  expect(location.hash).toBe('#/Issue');
});
