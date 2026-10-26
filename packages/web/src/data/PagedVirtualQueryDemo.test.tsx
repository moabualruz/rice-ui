import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';

import { PagedVirtualQueryDemo, pagedDemoQueryClient } from './PagedVirtualQueryDemo';

const labels = {
  filter: 'Filter assets',
  listLabel: 'Synthetic paged asset inventory',
  create: 'Create asset',
  update: 'Update first asset',
  delete: 'Delete first asset',
  revoke: 'Revoke session',
  switchSession: 'Switch session',
  pollRefresh: 'Apply poll update',
  sessionState: (principal: string, state: string) => `${principal}: ${state}`,
  summary: (rowCount: number, pageCount: number) => `${rowCount} rows from ${pageCount} retained pages`,
};

beforeEach(() => pagedDemoQueryClient.clear());
afterEach(() => {
  cleanup();
  pagedDemoQueryClient.clear();
});

test('the web demo reflects mutations, poll invalidation, revocation and session replacement', async () => {
  render(<PagedVirtualQueryDemo labels={labels} />);
  expect(await screen.findByText('Synthetic asset 1')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: labels.create }));
  expect(await screen.findByText('New synthetic asset 501')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: labels.update }));
  expect(await screen.findByText('New synthetic asset 501 updated')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: labels.delete }));
  await waitFor(() => expect(screen.queryByText('New synthetic asset 501 updated')).not.toBeInTheDocument());

  fireEvent.click(screen.getByRole('button', { name: labels.pollRefresh }));
  expect(await screen.findByText('Synthetic asset 1 refreshed')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: labels.revoke }));
  expect(await screen.findByText('storybook-user: revoked')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText('0 rows from 0 retained pages')).toBeInTheDocument());

  fireEvent.click(screen.getByRole('button', { name: labels.switchSession }));
  expect(await screen.findByText('storybook-user-2 asset 1')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: labels.pollRefresh }));
  expect(await screen.findByText('storybook-user-2 asset 1 refreshed')).toBeInTheDocument();
});
