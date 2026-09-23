import { render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { ItemView } from './ItemView';
import type { Item } from '../lib/api';

const items: Item[] = [
  { id: 'i1', kind: 'Issue', title: 'wire the adapter', status: 'open', blockedBy: 0, unblocks: 2 },
];

test('renders rows from the injected loader', async () => {
  render(<ItemView load={async () => items} />);
  await waitFor(() => expect(screen.getByText('wire the adapter')).toBeInTheDocument());
});

test('shows the empty message when the list is empty', async () => {
  render(<ItemView load={async () => []} empty="No failures." />);
  await waitFor(() => expect(screen.getByText('No failures.')).toBeInTheDocument());
});

test('shows an alert when the loader fails', async () => {
  render(
    <ItemView
      load={async () => {
        throw new Error('boom');
      }}
    />,
  );
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('boom'));
});

import { fireEvent } from '@testing-library/react';
import { statusOf } from './ItemView';

const mixed: Item[] = [
  { id: 'b', kind: 'Issue', title: 'blocked one', status: 'open', blockedBy: 2, unblocks: 0 },
  { id: 'r1', kind: 'Issue', title: 'ready low', status: 'open', blockedBy: 0, unblocks: 1 },
  { id: 'r2', kind: 'PullRequest', title: 'ready high', status: 'open', blockedBy: 0, unblocks: 5 },
  { id: 'd', kind: 'Issue', title: 'done one', status: 'resolved', blockedBy: 0, unblocks: 0 },
];

test('status is derived with a word, never colour alone', () => {
  expect(statusOf(mixed[0]).word).toBe('Blocked');
  expect(statusOf(mixed[1]).word).toBe('Ready');
  expect(statusOf(mixed[3]).word).toBe('Done');
  expect(statusOf({ ...mixed[1], status: 'in-progress' }).word).toBe('In progress');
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
  // CI kinds use the neutral CI lifecycle (github ciStatus): open is running, resolved is passed.
  expect(as('Pipeline', 'open').word).toBe('Running');
  expect(as('Job', 'resolved').word).toBe('Passed');
});

test('stale machines and the incident lifecycle read as their own state, not as ready work', () => {
  const as = (kind: string, status: string) => statusOf({ id: 'x', kind, title: 'x', status, blockedBy: 0, unblocks: 0 });
  expect(as('Machine', 'stale').word).toBe('Stale');
  expect(as('Machine', 'stale').tone).toBe('blocked');
  expect(as('Incident', 'open').word).toBe('Open');
  expect(as('Incident', 'open').tone).toBe('blocked');
  expect(as('Incident', 'acknowledged').word).toBe('Acknowledged');
  expect(as('Incident', 'mitigated').word).toBe('Mitigated');
  expect(as('Incident', 'postmortem').word).toBe('Postmortem');
  expect(as('Incident', 'resolved').word).toBe('Done');
});

test('rows sort by status then unblocks, and each status shows its word', async () => {
  render(<ItemView load={async () => mixed} />);
  await waitFor(() => expect(screen.getByText('ready high')).toBeInTheDocument());
  const titles = screen.getAllByTestId('item-title').map((e) => e.textContent);
  expect(titles).toEqual(['ready high', 'ready low', 'blocked one', 'done one']);
  expect(screen.getAllByText('Blocked').length).toBeGreaterThan(0);
});

test('the status filter narrows rows, and the empty state resets it', async () => {
  const { rerender } = render(<ItemView load={async () => mixed} />);
  await waitFor(() => expect(screen.getByText('ready high')).toBeInTheDocument());
  expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Blocked' }));
  expect(screen.queryByText('ready high')).not.toBeInTheDocument();
  expect(screen.getByText('blocked one')).toBeInTheDocument();
  // The chosen filter is announced, not shown by colour alone.
  expect(screen.getByRole('button', { name: 'Blocked' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(screen.getByRole('button', { name: 'All' }));
  expect(screen.getAllByTestId('item-title')).toHaveLength(mixed.length);

  // A refetch can leave no row in the chosen status: the list says so and offers the way back.
  fireEvent.click(screen.getByRole('button', { name: 'Blocked' }));
  rerender(<ItemView load={async () => mixed.filter((r) => r.id !== 'b')} />);
  await screen.findByText(/No rows match this filter/);
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  expect(screen.getAllByTestId('item-title')).toHaveLength(mixed.length - 1);
  expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
});

test('a refetch (new loader, same view) keeps the chosen filter and the rows on screen', async () => {
  const { rerender } = render(<ItemView load={async () => mixed} />);
  await waitFor(() => expect(screen.getByText('ready high')).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Blocked' }));

  let resolve: (v: Item[]) => void = () => {};
  rerender(<ItemView load={() => new Promise<Item[]>((r) => (resolve = r))} />);
  // While the refetch is in flight the old rows stay (no Loading flash), still filtered.
  expect(screen.queryByText('Loading...')).toBeNull();
  expect(screen.getByText('blocked one')).toBeInTheDocument();
  expect(screen.queryByText('ready high')).toBeNull();

  resolve([...mixed, { id: 'b2', kind: 'Issue', title: 'blocked two', status: 'blocked', blockedBy: 0, unblocks: 0 }]);
  await waitFor(() => expect(screen.getByText('blocked two')).toBeInTheDocument());
  expect(screen.queryByText('ready high')).toBeNull();
});

test('grouped by Repository: one header per repo, rows under it, unowned rows last; the id line names the repo', async () => {
  const rows: Item[] = [
    { id: 'x', kind: 'Plan', title: 'workspace plan', status: 'open', blockedBy: 0, unblocks: 9 },
    { id: 'w1', kind: 'Issue', title: 'web one', status: 'open', blockedBy: 0, unblocks: 1, repository: 'acme/web' },
    { id: 'a1', kind: 'Issue', title: 'api one', status: 'open', blockedBy: 0, unblocks: 0, repository: 'acme/api' },
    { id: 'w2', kind: 'Issue', title: 'web two', status: 'open', blockedBy: 0, unblocks: 5, repository: 'acme/web' },
  ];
  const opened: string[] = [];
  render(<ItemView load={async () => rows} groupByRepository onSelect={(it) => opened.push(it.id)} />);
  await waitFor(() => expect(screen.getByText('web one')).toBeInTheDocument());
  const table = screen.getByRole('table');
  expect(within(table).getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['acme/api', 'acme/web', 'No Repository']);
  expect(screen.getAllByTestId('item-title').map((e) => e.textContent)).toEqual(['api one', 'web two', 'web one', 'workspace plan']);
  expect(screen.getByText('w2 · acme/web')).toBeInTheDocument();
  // Keyboard order follows the grouped order.
  fireEvent.keyDown(table, { key: 'ArrowDown' });
  fireEvent.keyDown(table, { key: 'ArrowDown' });
  fireEvent.keyDown(table, { key: 'Enter' });
  expect(opened).toEqual(['w2']);
});

// A live change event refetches the open list (a new load); the status the user picked must survive
// it, or a save made after any event would record the reverted filter. Only a new nav resets it (App
// keys ItemView on the nav entry).
test('a refetch keeps the picked status filter', async () => {
  const onFilterChange = vi.fn();
  const { rerender } = render(<ItemView load={async () => mixed} onFilterChange={onFilterChange} />);
  await waitFor(() => expect(screen.getByText('ready high')).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Blocked' }));
  rerender(<ItemView load={async () => mixed} onFilterChange={onFilterChange} />);
  await waitFor(() => expect(screen.getByText('blocked one')).toBeInTheDocument());
  expect(screen.queryByText('ready high')).not.toBeInTheDocument();
  expect(onFilterChange).toHaveBeenLastCalledWith('Blocked');
});

test('arrow keys move the focused row and Enter opens it', async () => {
  const opened: string[] = [];
  render(<ItemView load={async () => mixed} onSelect={(it) => opened.push(it.id)} />);
  await waitFor(() => expect(screen.getByText('ready high')).toBeInTheDocument());
  const table = screen.getByRole('table');
  fireEvent.keyDown(table, { key: 'ArrowDown' }); // first row
  fireEvent.keyDown(table, { key: 'ArrowDown' }); // second row
  fireEvent.keyDown(table, { key: 'Enter' });
  expect(opened).toEqual(['r1']);
  fireEvent.keyDown(table, { key: 'ArrowUp' }); // first row
  fireEvent.keyDown(table, { key: 'ArrowUp' }); // already first: stays
  fireEvent.keyDown(table, { key: 'Enter' });
  expect(opened).toEqual(['r1', 'r2']);
  // Keys the table does not own pass through, so Tab still leaves it.
  expect(fireEvent.keyDown(table, { key: 'Tab' })).toBe(true);
});

test('priority, assignee and age columns; priority breaks status ties before unblocks', async () => {
  const now = Date.parse('2026-09-22T12:00:00Z');
  const rows: Item[] = [
    { id: 'a', kind: 'Issue', title: 'low prio many unblocks', status: 'open', blockedBy: 0, unblocks: 9, priority: 'P3' },
    { id: 'b', kind: 'Issue', title: 'urgent', status: 'open', blockedBy: 0, unblocks: 0, priority: 'P0', assignee: 'alice', createdAt: '2026-09-19T12:00:00Z' },
  ];
  render(<ItemView load={async () => rows} now={now} />);
  await waitFor(() => expect(screen.getByText('urgent')).toBeInTheDocument());
  expect(screen.getAllByTestId('item-title').map((e) => e.textContent)).toEqual(['urgent', 'low prio many unblocks']);
  expect(screen.getByText('P0')).toBeInTheDocument();
  expect(screen.getByText('alice')).toBeInTheDocument();
  expect(screen.getByText('3d')).toBeInTheDocument();
});
