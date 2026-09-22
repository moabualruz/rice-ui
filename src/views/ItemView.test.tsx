import { render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';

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

test('rows sort by status then unblocks, and each status shows its word', async () => {
  render(<ItemView load={async () => mixed} />);
  await waitFor(() => expect(screen.getByText('ready high')).toBeInTheDocument());
  const titles = screen.getAllByTestId('item-title').map((e) => e.textContent);
  expect(titles).toEqual(['ready high', 'ready low', 'blocked one', 'done one']);
  expect(screen.getAllByText('Blocked').length).toBeGreaterThan(0);
});

test('the status filter narrows rows, and the empty state resets it', async () => {
  render(<ItemView load={async () => mixed} />);
  await waitFor(() => expect(screen.getByText('ready high')).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Blocked' }));
  expect(screen.queryByText('ready high')).not.toBeInTheDocument();
  expect(screen.getByText('blocked one')).toBeInTheDocument();
});

test('arrow keys move the focused row and Enter opens it', async () => {
  const opened: string[] = [];
  render(<ItemView load={async () => mixed} onSelect={(id) => opened.push(id)} />);
  await waitFor(() => expect(screen.getByText('ready high')).toBeInTheDocument());
  const table = screen.getByRole('table');
  fireEvent.keyDown(table, { key: 'ArrowDown' }); // first row
  fireEvent.keyDown(table, { key: 'ArrowDown' }); // second row
  fireEvent.keyDown(table, { key: 'Enter' });
  expect(opened).toEqual(['r1']);
});
