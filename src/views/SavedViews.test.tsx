import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import App from '../App';
import { SaveView, baseOf } from './SavedViews';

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
    vi.fn(async (url: string) => {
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
      if (url.startsWith('/api/order')) {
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
});

// Saving the open list patches only `views` through the bearer-guarded PUT, appending to the views
// already known (including ones saved earlier this session, before a restart serves them).
test('save as view sends the op, kind, scope and filter as a views-only patch', async () => {
  const save = vi.fn(async () => ({}));
  const onSaved = vi.fn();
  const existing = { id: 'ready', title: 'Ready', op: 'frontier' };
  render(
    <SaveView base={{ op: 'order', kind: 'Issue' }} scope="workspace/1" filter="Blocked" views={[existing]} save={save} onSaved={onSaved} />,
  );
  fireEvent.change(screen.getByLabelText('View name'), { target: { value: 'My blocked work' } });
  fireEvent.change(screen.getByLabelText('Token'), { target: { value: 'tok' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save view' }));
  const saved = { id: 'my-blocked-work', title: 'My blocked work', op: 'order', kind: 'Issue', scope: 'workspace/1', status: 'Blocked' };
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
  expect(save).toHaveBeenCalledWith({ views: [existing, saved] }, 'tok');
  expect(screen.getByRole('status')).toHaveTextContent('Saved');
});

test('baseOf maps a list screen onto the op a saved view reruns', () => {
  expect(baseOf('frontier')).toEqual({ op: 'frontier' });
  expect(baseOf('incidents')).toEqual({ op: 'incidents' });
  expect(baseOf('PullRequest')).toEqual({ op: 'order', kind: 'PullRequest' });
  expect(baseOf('view:x', { id: 'x', title: 'X', op: 'failures' })).toEqual({ op: 'failures', kind: undefined });
});
