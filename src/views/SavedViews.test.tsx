import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import App from '../App';
import { SaveView, baseOf } from './SavedViews';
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
      // Only the Issue listing has rows: the scope tree's Workspace and Repository lookups stay empty.
      if (url.startsWith('/api/order?kind=Issue')) {
        return new Response(JSON.stringify({ ordered: [row('iss/stuck', 'blocked'), row('iss/free', 'open')], cyclic: [] }));
      }
      return new Response(JSON.stringify({ items: [] }));
    }),
  );
  render(<App />);
  const views = await screen.findByRole('group', { name: 'Views' });
  const entry = await waitFor(() => {
    const b = [...views.querySelectorAll('button')].find((x) => x.textContent === 'Blocked issues');
    if (!b) throw new Error('saved view not in the rail');
    return b;
  });
  fireEvent.click(entry);
  await waitFor(() => expect(screen.getByText('iss/stuck title')).toBeInTheDocument());
  expect(urls).toContain('/api/order?kind=Issue');
  expect(screen.queryByText('iss/free title')).not.toBeInTheDocument();

  // Leaving the view for another list drops its preset filter.
  // The rail entry's name carries its count (Issues 0), so match the label prefix.
  fireEvent.click(within(screen.getByRole('group', { name: 'Entities' })).getByRole('button', { name: /^Issues\b/ }));
  await waitFor(() => expect(screen.getByText('iss/free title')).toBeInTheDocument());
});

// Saving the open list sends only the new view through the bearer-guarded PUT; the server upserts it
// by id into the file, so views this page never saw (saved before a reload, or in another tab) stay.
test('save as view sends the op, kind, scope and filter as a single-view patch', async () => {
  const save = vi.fn(async () => ({}));
  const onSaved = vi.fn();
  render(<SaveView base={{ op: 'order', kind: 'Issue' }} scope="workspace/1" filter="Blocked" save={save} onSaved={onSaved} />);
  fireEvent.change(screen.getByLabelText('View name'), { target: { value: 'My blocked work' } });
  fireEvent.change(screen.getByLabelText('Token'), { target: { value: 'tok' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save view' }));
  const saved = { id: 'my-blocked-work', title: 'My blocked work', op: 'order', kind: 'Issue', scope: 'workspace/1', status: 'Blocked' };
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
  expect(save).toHaveBeenCalledWith({ views: [saved] }, 'tok');
  expect(screen.getByRole('status')).toHaveTextContent('Saved');
});

test('baseOf maps a list screen onto the op a saved view reruns', () => {
  expect(baseOf('frontier')).toEqual({ op: 'frontier' });
  expect(baseOf('incidents')).toEqual({ op: 'incidents' });
  expect(baseOf('PullRequest')).toEqual({ op: 'order', kind: 'PullRequest' });
  expect(baseOf('view:x', { id: 'x', title: 'X', op: 'failures' })).toEqual({ op: 'failures', kind: undefined });
});
