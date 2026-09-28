import { act, render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import App, { crumbsOf, openWorkOf, scopeTree } from './App';
import type { Item } from './lib/api';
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
  render(<App />);
  fireEvent.click(nav('Order'));
  fireEvent.click(await screen.findByText('Issue one'));
  await within(drawer()).findByText('Next steps');
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'done' } });
  fireEvent.change(screen.getByLabelText('Assignee'), { target: { value: 'ana' } });

  fireEvent.click(within(screen.getByRole('group', { name: 'Kind' })).getByRole('button', { name: 'PullRequest' }));
  fireEvent.click(await screen.findByText('PullRequest one'));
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

test('a /api/watch change event refetches the open list and the fleet strip', async () => {
  const urls = recordingApi();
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
  await waitFor(() => expect(urls.filter((u) => u === '/api/frontier')).toHaveLength(1));
  expect(urls).toContain('sse:/api/watch');
  act(() => source!.onmessage!({ data: '{"kind":"set-status"}' }));
  await waitFor(() => expect(urls.filter((u) => u === '/api/frontier')).toHaveLength(2));
  expect(urls.filter((u) => u === '/api/fleet')).toHaveLength(2);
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
  const machine = { id: 'agent:mkh-pc', kind: 'Machine', title: 'mkh-pc', status: 'up', blockedBy: 0, unblocks: 0 };
  const down = { id: 'agent:mkh-pc-2', kind: 'Runner', title: 'mkh-pc-2', status: 'offline', blockedBy: 0, unblocks: 0 };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = pathOf(input);
      if (url === '/api/fleet')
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
                  'agent:mkh-pc-nvme-1': { tier: 'big', pool: 'nvme', labels: [], job: { repo: 'o/r' }, disk: null },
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
  fireEvent.click(within(machines).getAllByRole('row')[1]);
  expect(await screen.findByRole('region', { name: 'Machine facts' })).toHaveTextContent('linux/amd64 · Ryzen · 32 cores');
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
