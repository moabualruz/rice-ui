import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';

import { ItemView } from './ItemView';
import type { Item } from '../lib/api';
import { shortId, statusOf } from '../lib/status';

afterEach(() => localStorage.clear());

const items: Item[] = [{ id: 'i1', kind: 'Issue', title: 'wire the adapter', status: 'open', blockedBy: 0, unblocks: 2 }];
const mixed: Item[] = [
  { id: 'b', kind: 'Issue', title: 'blocked one', status: 'open', blockedBy: 2, unblocks: 0 },
  { id: 'r1', kind: 'Issue', title: 'ready low', status: 'open', blockedBy: 0, unblocks: 1 },
  { id: 'r2', kind: 'PullRequest', title: 'ready high', status: 'open', blockedBy: 0, unblocks: 5 },
  { id: 'd', kind: 'Issue', title: 'done one', status: 'resolved', blockedBy: 0, unblocks: 0 },
];
const titles = () => screen.getAllByTestId('item-title').map((e) => e.textContent);

// Harness keeps the selection like App does, so keyboard moves and grabs can be observed.
function Harness(props: Partial<React.ComponentProps<typeof ItemView>> & { load: () => Promise<Item[]> }) {
  const [sel, setSel] = useState<Item | null>(null);
  const [shown, setShown] = useState<string[]>([]);
  return (
    <>
      <ItemView
        {...props}
        selectedId={sel?.id}
        onSelect={(it, show) => {
          setSel(it);
          if (show) setShown((s) => [...s, it.id]);
          props.onSelect?.(it, show);
        }}
      />
      <output aria-label="opened">{shown.join(',')}</output>
    </>
  );
}

test('renders rows under the view head, with the count in scope', async () => {
  render(<ItemView load={async () => items} title="Issues" scopeTitle="curaos" />);
  await screen.findByText('wire the adapter');
  expect(screen.getByRole('heading', { level: 1, name: 'Issues' })).toBeInTheDocument();
  expect(screen.getByText('1 in curaos.')).toBeInTheDocument();
});

test('shows the loading skeleton, then the empty state naming the scope', async () => {
  let resolve!: (v: Item[]) => void;
  render(<ItemView load={() => new Promise((r) => (resolve = r))} empty="No failures" title="Failures" />);
  expect(screen.getByRole('status', { name: 'Loading failures' })).toBeInTheDocument();
  await act(async () => resolve([]));
  expect(screen.getByText('No failures')).toBeInTheDocument();
  expect(screen.getByText(/Nothing in All workspaces yet/)).toBeInTheDocument();
});

test('a failed load is a readable error with a retry that reloads', async () => {
  let n = 0;
  const load = vi.fn(async () => {
    if (n++ === 0) throw new Error('boom');
    return items;
  });
  render(<ItemView load={load} title="Issues" />);
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not load issuesboom'));
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('wire the adapter');
});

test('status is derived with a word, never colour alone', () => {
  expect(statusOf(mixed[0]).word).toBe('Blocked');
  expect(statusOf(mixed[1]).word).toBe('Ready');
  expect(statusOf(mixed[3]).word).toBe('Done');
  expect(statusOf({ ...mixed[1], status: 'in-progress' }).word).toBe('In progress');
  expect(statusOf({ ...mixed[1], status: 'in-review' }).word).toBe('In review');
  expect(statusOf({ ...mixed[1], status: 'claimed' }).word).toBe('Claimed');
  expect(statusOf({ ...mixed[1], status: 'blocked', blockedBy: 0 }).word).toBe('Blocked');
});

test('fleet and people statuses read as their own state, not as work', () => {
  const as = (kind: string, status: string) => statusOf({ id: 'x', kind, title: 'x', status, blockedBy: 0, unblocks: 0 });
  expect(as('Machine', 'up').word).toBe('Up');
  expect(as('Machine', 'down').word).toBe('Down');
  expect(as('Machine', 'unknown').word).toBe('Unknown');
  expect(as('Runner', 'idle').word).toBe('Idle');
  expect(as('Runner', 'busy').word).toBe('Busy');
  expect(as('Runner', 'offline').word).toBe('Offline');
  expect(as('Person', 'active').word).toBe('Active');
  expect(as('Job', 'failed').word).toBe('Failing');
  expect(as('Pipeline', 'open').word).toBe('Running');
  expect(as('Job', 'resolved').word).toBe('Passed');
});

test('stale machines and the incident lifecycle read as their own state, not as ready work', () => {
  const as = (kind: string, status: string) => statusOf({ id: 'x', kind, title: 'x', status, blockedBy: 0, unblocks: 0 });
  expect(as('Machine', 'stale').tone).toBe('blocked');
  expect(as('Incident', 'open').word).toBe('Open');
  expect(as('Incident', 'acknowledged').word).toBe('Acknowledged');
  expect(as('Incident', 'mitigated').word).toBe('Mitigated');
  expect(as('Incident', 'postmortem').word).toBe('Postmortem');
  expect(as('Incident', 'resolved').word).toBe('Done');
});

test('a mirrored issue or PR shows its forge number; other ids stay as stored', () => {
  expect(shortId('github:acme/web:issue/1171')).toBe('#1171');
  expect(shortId('github:acme/web:pull/12')).toBe('#12');
  expect(shortId('iss:138')).toBe('iss:138');
});

test('rows sort by status, then priority, then unblocks; each status shows its word', async () => {
  render(<ItemView load={async () => mixed} />);
  await screen.findByText('ready high');
  expect(titles()).toEqual(['ready high', 'ready low', 'blocked one', 'done one']);
  expect(within(screen.getByRole('table')).getByText('Blocked')).toBeInTheDocument();
});

test('the status segments always list the design statuses with counts; picking one filters and Reset filters restores', async () => {
  const onFilterChange = vi.fn();
  const { rerender } = render(<ItemView load={async () => mixed} onFilterChange={onFilterChange} />);
  await screen.findByText('ready high');
  const seg = screen.getByRole('group', { name: 'Filter by status' });
  expect(within(seg).getAllByRole('button').map((b) => b.textContent)).toEqual(['All 4', 'Ready 2', 'In progress 0', 'In review 0', 'Blocked 1', 'Done 1']);
  fireEvent.click(within(seg).getByRole('button', { name: 'Blocked 1' }));
  expect(titles()).toEqual(['blocked one']);
  expect(within(seg).getByRole('button', { name: 'Blocked 1' })).toHaveAttribute('aria-pressed', 'true');
  expect(onFilterChange).toHaveBeenLastCalledWith('Blocked');
  fireEvent.click(within(seg).getByRole('button', { name: 'All 4' }));
  expect(titles()).toHaveLength(4);
  expect(onFilterChange).toHaveBeenLastCalledWith(null);

  // A refetch can leave no row in the chosen status: the list says so and offers the way back.
  fireEvent.click(within(seg).getByRole('button', { name: 'Blocked 1' }));
  rerender(<ItemView load={async () => mixed.filter((r) => r.id !== 'b')} onFilterChange={onFilterChange} />);
  await screen.findByText('Nothing matches these filters');
  expect(screen.getByText(/No blocked items in All workspaces/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
  expect(titles()).toHaveLength(3);
});

test('fleet lists show their own states as segments and no work legend', async () => {
  render(<ItemView load={async () => [{ id: 'm', kind: 'Machine', title: 'mkh-pc', status: 'up', blockedBy: 0, unblocks: 0 }]} />);
  await screen.findByText('mkh-pc');
  expect(within(screen.getByRole('group', { name: 'Filter by status' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['All 1', 'Up 1']);
  expect(screen.queryByRole('group', { name: 'How to read the table' })).toBeNull();
  expect(screen.queryByLabelText('Filter by kind')).toBeNull();
});

test('the kind filter narrows to one kind or to items with blockers', async () => {
  render(<ItemView load={async () => mixed} />);
  await screen.findByText('ready high');
  expect(screen.getByRole('group', { name: 'How to read the table' })).toHaveTextContent('Blockers: open items this waits on');
  fireEvent.change(screen.getByLabelText('Filter by kind'), { target: { value: 'PullRequest' } });
  expect(titles()).toEqual(['ready high']);
  fireEvent.change(screen.getByLabelText('Filter by kind'), { target: { value: 'deps' } });
  expect(titles()).toEqual(['blocked one']);
  fireEvent.click(within(screen.getByRole('group', { name: 'Filter by status' })).getByRole('button', { name: 'Ready 0' }));
  expect(screen.getByText(/No ready items of this kind/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
  expect(titles()).toHaveLength(4);
});

test('a header click sorts by that column, again reverses it, a third time returns to the design order', async () => {
  const now = Date.parse('2026-09-22T12:00:00Z');
  const rows: Item[] = [
    { id: 'a', kind: 'Issue', title: 'alpha', status: 'open', blockedBy: 0, unblocks: 1, assignee: 'zed', createdAt: '2026-09-21T12:00:00Z' },
    { id: 'b', kind: 'ADR', title: 'bravo', status: 'open', blockedBy: 3, unblocks: 0, priority: 'P1', createdAt: '2026-09-01T12:00:00Z' },
    { id: 'c', kind: 'Plan', title: 'charlie', status: 'in-review', blockedBy: 0, unblocks: 4, priority: 'P0', assignee: 'amy' },
  ];
  render(<ItemView load={async () => rows} now={now} />);
  await screen.findByText('alpha');
  const design = titles();
  const header = (n: string) => screen.getByRole('columnheader', { name: new RegExp(n, 'i') });
  fireEvent.click(within(header('Item')).getByRole('button'));
  expect(header('Item')).toHaveAttribute('aria-sort', 'ascending');
  expect(titles()).toEqual(['alpha', 'bravo', 'charlie']);
  fireEvent.click(within(header('Item')).getByRole('button'));
  expect(header('Item')).toHaveAttribute('aria-sort', 'descending');
  expect(titles()).toEqual(['charlie', 'bravo', 'alpha']);
  fireEvent.click(within(header('Item')).getByRole('button'));
  expect(header('Item')).not.toHaveAttribute('aria-sort');
  expect(titles()).toEqual(design);
  for (const [col, want] of [
    ['Kind', ['bravo', 'alpha', 'charlie']],
    ['Status', ['alpha', 'charlie', 'bravo']],
    ['Priority', ['charlie', 'bravo', 'alpha']],
    ['Blockers', ['alpha', 'charlie', 'bravo']],
    ['Unblocks', ['bravo', 'alpha', 'charlie']],
    ['Assignee', ['charlie', 'alpha', 'bravo']],
    ['Age', ['alpha', 'bravo', 'charlie']],
  ] as const) {
    fireEvent.click(within(header(col)).getByRole('button'));
    expect(titles(), col).toEqual(want);
    fireEvent.click(within(header(col)).getByRole('button'));
    fireEvent.click(within(header(col)).getByRole('button'));
  }
});

test('priority, assignee and age columns; priority breaks status ties before unblocks', async () => {
  const now = Date.parse('2026-09-22T12:00:00Z');
  const rows: Item[] = [
    { id: 'a', kind: 'Issue', title: 'low prio many unblocks', status: 'open', blockedBy: 0, unblocks: 9, priority: 'P3' },
    { id: 'b', kind: 'Issue', title: 'urgent', status: 'open', blockedBy: 0, unblocks: 0, priority: 'P0', assignee: 'alice', createdAt: '2026-09-19T12:00:00Z' },
  ];
  render(<ItemView load={async () => rows} now={now} />);
  await screen.findByText('urgent');
  expect(titles()).toEqual(['urgent', 'low prio many unblocks']);
  expect(screen.getByText('P0')).toBeInTheDocument();
  expect(screen.getByText('alice')).toBeInTheDocument();
  expect(screen.getByText('Unassigned')).toBeInTheDocument();
  expect(screen.getByText('3d')).toBeInTheDocument();
});

test('grouped by Repository: one header per repo with its counts, unowned rows last; the id line names the repo', async () => {
  const rows: Item[] = [
    { id: 'x', kind: 'Plan', title: 'workspace plan', status: 'open', blockedBy: 0, unblocks: 9 },
    { id: 'w1', kind: 'Issue', title: 'web one', status: 'open', blockedBy: 0, unblocks: 1, repository: 'acme/web' },
    { id: 'a1', kind: 'Issue', title: 'api one', status: 'open', blockedBy: 0, unblocks: 0, repository: 'acme/api' },
    { id: 'w2', kind: 'Issue', title: 'web two', status: 'open', blockedBy: 1, unblocks: 5, repository: 'acme/web' },
  ];
  render(<Harness load={async () => rows} groupByRepository />);
  await screen.findByText('web one');
  const table = screen.getByRole('table');
  expect(within(table).getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['acme/api1 ready · 1 total', 'acme/web1 ready · 2 total', 'No Repository1 ready · 1 total']);
  expect(titles()).toEqual(['api one', 'web one', 'web two', 'workspace plan']);
  expect(screen.getByText('w2')).toBeInTheDocument();
  // Keyboard order follows the grouped order.
  fireEvent.keyDown(table, { key: 'ArrowDown' });
  fireEvent.keyDown(table, { key: 'ArrowDown' });
  fireEvent.keyDown(table, { key: 'Enter' });
  expect(screen.getByLabelText('opened')).toHaveTextContent('w1');
});

test('a list with no Repository on any row is not grouped', async () => {
  const rows: Item[] = [{ id: 'p1', kind: 'Project', title: 'Control plane v1', status: 'open', blockedBy: 0, unblocks: 0 }];
  render(<Harness load={async () => rows} groupByRepository />);
  await screen.findByText('Control plane v1');
  expect(within(screen.getByRole('table')).queryAllByRole('rowheader')).toEqual([]);
});

test('arrow keys move the selection and focus, Home and End jump, Enter opens it, other keys pass through', async () => {
  render(<Harness load={async () => mixed} />);
  await screen.findByText('ready high');
  const table = screen.getByRole('table');
  const row = (id: string) => table.querySelector(`tr[data-id="${id}"]`)!;
  fireEvent.keyDown(table, { key: 'ArrowDown' });
  expect(row('r2')).toHaveAttribute('aria-selected', 'true');
  expect(row('r2')).toHaveFocus();
  fireEvent.keyDown(table, { key: 'ArrowDown' });
  fireEvent.keyDown(table, { key: 'Enter' });
  expect(screen.getByLabelText('opened')).toHaveTextContent('r1');
  fireEvent.keyDown(table, { key: 'End' });
  expect(row('d')).toHaveFocus();
  fireEvent.keyDown(table, { key: 'Home' });
  fireEvent.keyDown(table, { key: 'ArrowUp' });
  expect(row('r2')).toHaveAttribute('tabindex', '0');
  expect(fireEvent.keyDown(table, { key: 'Tab' })).toBe(true);
  fireEvent.click(screen.getByText('done one'));
  expect(screen.getByLabelText('opened')).toHaveTextContent('r1,d');
});

test('a refetch (new loader, same view) keeps the chosen filter and the rows on screen', async () => {
  const { rerender } = render(<ItemView load={async () => mixed} queryDeps={['issues']} />);
  await screen.findByText('ready high');
  fireEvent.click(screen.getByRole('button', { name: 'Blocked 1' }));
  let resolve: (v: Item[]) => void = () => {};
  rerender(<ItemView load={() => new Promise<Item[]>((r) => (resolve = r))} queryDeps={['issues']} />);
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.getByText('blocked one')).toBeInTheDocument();
  await act(async () => resolve([...mixed, { id: 'b2', kind: 'Issue', title: 'blocked two', status: 'blocked', blockedBy: 0, unblocks: 0 }]));
  expect(screen.getByText('blocked two')).toBeInTheDocument();
  expect(screen.queryByText('ready high')).toBeNull();
});

test('the same query accepts an overtaken snapshot despite new loader closures', async () => {
  let first!: (value: Item[]) => void;
  let next!: (value: Item[]) => void;
  const { rerender } = render(<ItemView load={() => new Promise<Item[]>((resolve) => { first = resolve; })} queryDeps={['issues', 'ws:a']} />);
  rerender(<ItemView load={() => new Promise<Item[]>((resolve) => { next = resolve; })} queryDeps={['issues', 'ws:a']} />);
  await act(async () => first(items));
  expect(screen.getByText('wire the adapter')).toBeInTheDocument();
  await act(async () => next([{ ...items[0], title: 'latest snapshot' }]));
  expect(screen.getByText('latest snapshot')).toBeInTheDocument();
});

test('a saved view presets its status filter and reports it', async () => {
  const onFilterChange = vi.fn();
  render(<ItemView load={async () => mixed} initialFilter="Ready" onFilterChange={onFilterChange} />);
  await screen.findByText('ready high');
  expect(titles()).toEqual(['ready high', 'ready low']);
  expect(onFilterChange).toHaveBeenCalledWith('Ready');
});

test('with autoSelect the first row is chosen without opening the overlay', async () => {
  const onSelect = vi.fn();
  render(<ItemView load={async () => mixed} autoSelect onSelect={onSelect} />);
  await waitFor(() => expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'r2' }), false));
});

test('the frontier head sums up the scope, shows the legend and keyboard hints', async () => {
  render(<ItemView load={async () => mixed} frontier groupByRepository scopeTitle="curaos" title="Ready frontier" />);
  await screen.findByText('ready high');
  expect(screen.getByText(/2 ready of 4 items in curaos\. Sorted by status.*Workspace scopes group rows by repository\./)).toBeInTheDocument();
  expect(screen.getByLabelText('Keyboard shortcuts')).toHaveTextContent('G grab next ready');
});

test('Grab next ready asks who is grabbing when the server names nobody, then grabs in the scope and opens the item', async () => {
  const rows: Item[] = [
    { id: 'taken', kind: 'Issue', title: 'taken', status: 'open', blockedBy: 0, unblocks: 9, assignee: 'ana' },
    { id: 'free', kind: 'Issue', title: 'free', status: 'open', blockedBy: 0, unblocks: 1 },
  ];
  const grab = vi.fn(async () => ({ item: { ...rows[1], status: 'claimed' } }));
  const load = vi.fn(async () => rows);
  render(<Harness load={load} frontier grab={grab} scope="ws:curaos" />);
  await screen.findByRole('table');
  fireEvent.click(screen.getByRole('button', { name: /Grab next ready/ }));
  const form = screen.getByRole('form', { name: 'Claim as' });
  expect(within(form).getByRole('button', { name: 'Grab' })).toBeDisabled();
  fireEvent.change(within(form).getByLabelText('Your name'), { target: { value: ' mkh ' } });
  fireEvent.submit(form);
  await waitFor(() => expect(grab).toHaveBeenCalledWith('ws:curaos', 'mkh'));
  expect(localStorage.getItem('rice.me')).toBe('mkh');
  await waitFor(() => expect(screen.getByLabelText('opened')).toHaveTextContent('free'));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));

  // G grabs again without asking; a text field keeps its G.
  fireEvent.keyDown(window, { key: 'g' });
  await waitFor(() => expect(grab).toHaveBeenCalledTimes(2));
  const input = document.createElement('input');
  document.body.appendChild(input);
  fireEvent.keyDown(input, { key: 'g' });
  fireEvent.keyDown(window, { key: 'g', metaKey: true });
  input.remove();
  expect(grab).toHaveBeenCalledTimes(2);
});

test('when /api/whoami names the caller, Grab asks nothing and lets the server attribute the claim', async () => {
  const grab = vi.fn(async () => ({ item: mixed[2] }));
  render(<ItemView load={async () => [mixed[2]]} frontier grab={grab} me="person/mkh" />);
  await screen.findByText('ready high');
  expect(screen.getByRole('button', { name: /Grab next ready/ })).toHaveAttribute('title', 'Claims as person/mkh');
  fireEvent.click(screen.getByRole('button', { name: /Grab next ready/ }));
  await waitFor(() => expect(grab).toHaveBeenCalledWith('', ''));
  expect(screen.queryByRole('form', { name: 'Claim as' })).toBeNull();
});

test('a refused grab shows the reason, and with nothing ready the button is off', async () => {
  localStorage.setItem('rice.me', 'mkh');
  const grab = vi.fn(async () => {
    throw new Error('Nothing is ready to grab in this scope.');
  });
  const { unmount } = render(<ItemView load={async () => [mixed[2]]} frontier grab={grab} />);
  await screen.findByText('ready high');
  fireEvent.click(screen.getByRole('button', { name: /Grab next ready/ }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Nothing is ready to grab in this scope.'));
  unmount();
  render(<ItemView load={async () => [mixed[0]]} frontier grab={grab} />);
  await screen.findByText('blocked one');
  expect(screen.getByRole('button', { name: /Grab next ready/ })).toBeDisabled();
  fireEvent.keyDown(window, { key: 'G' });
  expect(grab).toHaveBeenCalledTimes(1);
});

test("the view's own head actions render beside the title, on plain lists and beside Grab on the frontier", async () => {
  const { unmount } = render(<ItemView load={async () => items} title="Releases" actions={<button>New Release</button>} />);
  expect(await screen.findByRole('button', { name: 'New Release' })).toBeInTheDocument();
  unmount();
  render(<ItemView load={async () => items} frontier actions={<button>Declare incident</button>} />);
  expect(await screen.findByRole('button', { name: 'Declare incident' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Grab next ready/ })).toBeInTheDocument();
});

test('the Status header keeps its name but takes the phone mark-only style its neighbours do not', async () => {
  render(<ItemView load={async () => items} title="Issues" />);
  await screen.findByText('wire the adapter');
  const label = (name: string) => screen.getByRole('columnheader', { name }).querySelector('span')!;
  expect(label('Status').textContent).toBe('Status');
  expect(label('Status').className).not.toBe('');
  expect(label('Kind').className).toBe('');
  expect(label('Blockers').className).toBe('');
});
