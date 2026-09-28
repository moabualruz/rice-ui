import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import App from '../App';
import { SaveView, baseOf, boardNav } from './SavedViews';
import { pathOf } from '../test/fetch';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const row = (id: string, status: string) => ({ id, kind: 'Issue', title: `${id} title`, status, blockedBy: 0, unblocks: 0 });

// A view saved in config shows up in the rail under Views, runs its op and kind, and opens with its
// status filter already applied.
test('a configured saved view appears in the rail and applies its filter', async () => {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      // The typed client passes a Request, raw fetch a URL string; pathOf reads both.
      const url = pathOf(input);
      urls.push(url);
      if (url.startsWith('/api/config')) {
        return new Response(
          JSON.stringify({
            mode: 'solo',
            isolation: 'shared',
            addr: ':1',
            storePath: 'x.db',
            sources: [],
            slos: [],
            views: [{ id: 'blocked', title: 'Blocked issues', op: 'order', kind: 'Issue', status: 'Blocked' }],
          }),
        );
      }
      if (url === '/api/fleet') {
        return new Response(JSON.stringify({ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } }));
      }
      if (url.startsWith('/api/context/')) {
        const id = decodeURIComponent(url.slice('/api/context/'.length));
        return new Response(JSON.stringify({ item: row(id, 'open'), blockers: [], links: [], related: [] }));
      }
      // Only the Issue listing has rows: the scope tree's Workspace and Repository lookups stay empty.
      if (url.startsWith('/api/order?kind=Issue')) {
        return new Response(JSON.stringify({ ordered: [row('iss/stuck', 'blocked'), row('iss/free', 'open')], cyclic: [] }));
      }
      if (url.startsWith('/api/context/')) {
        const id = decodeURIComponent(url.slice('/api/context/'.length));
        return new Response(JSON.stringify({ item: row(id, id === 'iss/stuck' ? 'blocked' : 'open'), related: [] }));
      }
      return new Response(JSON.stringify({ items: [] }));
    }),
  );
  render(<App />);
  const views = await screen.findByRole('group', { name: 'Views' });
  const entry = await waitFor(() => {
    const b = [...views.querySelectorAll('a')].find((x) => x.textContent?.startsWith('Blocked issues'));
    if (!b) throw new Error('saved view not in the rail');
    return b;
  });
  fireEvent.click(entry);
  await waitFor(() => expect(screen.getByText('iss/stuck title')).toBeInTheDocument());
  expect(await screen.findByRole('heading', { name: 'iss/stuck title' })).toBeInTheDocument();
  expect(urls).toContain('/api/order?kind=Issue');
  expect(screen.queryByText('iss/free title')).not.toBeInTheDocument();

  // Leaving the view for another list drops its preset filter.
  // The rail entry's name carries its count (Issues 0), so match the label prefix.
  fireEvent.click(within(screen.getByRole('group', { name: 'Entities' })).getByRole('link', { name: /^Issues\b/ }));
  await waitFor(() => expect(screen.getByText('iss/free title')).toBeInTheDocument());
});

// Saving the open list adds the one new view through POST /api/views as the signed-in user: a saved
// view is not configuration, so the form asks for no admin key.
test('save as view sends the op, kind, scope and filter as one new view, with no key', async () => {
  const save = vi.fn(async () => ({}));
  const onSaved = vi.fn();
  render(<SaveView base={{ op: 'order', kind: 'Issue' }} scope="workspace/1" filter="Blocked" save={save} onSaved={onSaved} />);
  expect(screen.queryByLabelText(/token/i)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('View name'), { target: { value: 'My blocked work' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save view' }));
  const saved = { id: 'my-blocked-work', title: 'My blocked work', op: 'order', kind: 'Issue', scope: 'workspace/1', status: 'Blocked' };
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
  expect(save).toHaveBeenCalledWith(saved);
  expect(screen.getByRole('status')).toHaveTextContent('Saved');
});

test('baseOf maps a list screen onto the op a saved view reruns', () => {
  expect(baseOf('frontier')).toEqual({ op: 'frontier' });
  expect(baseOf('incidents')).toEqual({ op: 'incidents' });
  expect(baseOf('PullRequest')).toEqual({ op: 'order', kind: 'PullRequest' });
  expect(baseOf('view:x', { id: 'x', title: 'X', op: 'failures' })).toEqual({ op: 'failures', kind: undefined });
});

// Vikunja boards are View nodes part-of their Project (ADR-0006). The rail's Views group lists the
// caller's visible ones (the read-scoped order op over kind View) next to config views, and opening one
// lists its project's issues: the project is the board's part-of parent in its context packet.
test('a mirrored board appears under Views and opens its project issues', async () => {
  const urls: string[] = [];
  const board = { id: 'vikunja:home:board/10', kind: 'View', title: 'Web / Kanban', status: 'open', blockedBy: 0, unblocks: 0 };
  const project = { id: 'vikunja:home:project/1', kind: 'Project', title: 'Web', status: 'open', blockedBy: 0, unblocks: 0 };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = pathOf(input);
      urls.push(url);
      if (url.startsWith('/api/config')) {
        return new Response(JSON.stringify({ mode: 'solo', isolation: 'shared', addr: ':1', storePath: 'x.db', sources: [], slos: [], views: [] }));
      }
      if (url === '/api/fleet') {
        return new Response(JSON.stringify({ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } }));
      }
      if (url === '/api/order?kind=View') return new Response(JSON.stringify({ ordered: [board], cyclic: [] }));
      if (url.startsWith('/api/context/')) {
        return new Response(
          JSON.stringify({
            item: board,
            blockers: [],
            links: [],
            related: [
              { rel: 'mirrors', dir: 'out', item: { ...project, id: 'vikunja:home', kind: 'Source' } },
              { rel: 'part-of', dir: 'out', item: project },
            ],
          }),
        );
      }
      if (url === `/api/order?kind=Issue&scope=${encodeURIComponent(project.id)}`) {
        return new Response(JSON.stringify({ ordered: [row('vikunja:home:task/1', 'open')], cyclic: [] }));
      }
      return new Response(JSON.stringify({ items: [] }));
    }),
  );
  render(<App />);
  const views = await screen.findByRole('group', { name: 'Views' });
  fireEvent.click(await within(views).findByRole('link', { name: 'Web / Kanban' }));
  await waitFor(() => expect(screen.getByText('vikunja:home:task/1 title')).toBeInTheDocument());
  expect(urls).toContain(`/api/order?kind=Issue&scope=${encodeURIComponent(project.id)}`);
  // A board is the project's list already: there is nothing to save as a view of it.
  expect(screen.queryByText('Save as view')).not.toBeInTheDocument();
});

// A board with no project in its packet (hidden from the caller, or a hand-made View) opens empty
// rather than listing every issue.
test('a board without a readable project opens empty', async () => {
  const load = boardNav({ id: 'v/1', kind: 'View', title: 'Loose', status: 'open', blockedBy: 0, unblocks: 0 }).load;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ item: {}, blockers: [], links: [], related: [] }))),
  );
  expect(await load()).toEqual([]);
});

test('a refused save shows the server error and lists nothing', async () => {
  const save = vi.fn(async () => {
    throw new Error('view save failed: 409 view ready exists');
  });
  const onSaved = vi.fn();
  render(<SaveView base={{ op: 'frontier' }} scope="" filter={null} save={save} onSaved={onSaved} />);
  fireEvent.change(screen.getByLabelText('View name'), { target: { value: 'Ready' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save view' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('409 view ready exists'));
  expect(onSaved).not.toHaveBeenCalled();
});
